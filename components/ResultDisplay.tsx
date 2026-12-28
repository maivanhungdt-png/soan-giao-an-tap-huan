import React, { useState, useMemo } from 'react';
import { Download, CheckCircle, FileText, ChevronDown, ChevronUp, Sparkles, RotateCcw } from 'lucide-react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import rehypeKatex from 'rehype-katex';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { 
  Document, 
  Paragraph, 
  TextRun, 
  HeadingLevel, 
  Packer, 
  UnderlineType, 
  Table, 
  TableRow, 
  TableCell, 
  BorderStyle,
  WidthType,
  AlignmentType,
  TableLayoutType,
  LineRuleType,
  PageOrientation,
  ImportedXmlComponent,
  Footer,
  ExternalHyperlink,
  ImageRun
} from 'docx';
import FileSaver from 'file-saver';
import { imageCache, lookupCachedImage, getUniqueValidEducationalImages } from '../services/imageCache';
import { EducationalImageRenderer } from './EducationalImageRenderer';
import { detectDiagramType, generateEducationalDiagramSvg, convertSvgToPngDataUrl } from '../utils/diagramGenerator';
import { ensureAllActivitiesInTwoColumnTable, convertTwoColumnActivityTablesToNoTable, moveImagesFromToChucToSanPham, normalizeStepFormatting, splitMergedStepsInCell, relocateAndSanitizeActivityCells, repairLineBoldDelimiters, isIntegrationLine, unwrapImageSolutionLayoutTables } from '../utils/tableFormatter';
import { repairRacToFrac, autoConvertPlainTextToLatex, convertMathImageTagsToLatex, ensureFormulasAreProperLatex, ensureSpaceAroundMath } from '../utils/mathFormatter';
import { parseLatexToDocxMath } from '../utils/mathDocxParser';
import { sanitizeMathAcrossText } from '../utils/mathSanitizer';

interface ResultDisplayProps {
  result: string | null;
  loading: boolean;
  onReset: () => void;
  teacherInfo?: {
    schoolName: string;
    teacherName: string;
    reviewerName?: string;
    phoneNumber: string;
    department: string;
    includeInHeader: boolean;
  };
  layoutFormat?: 'table' | 'no_table';
  onChangeLayoutFormat?: (format: 'table' | 'no_table') => void;
}

const ResultDisplay: React.FC<ResultDisplayProps> = ({ result, loading, onReset, teacherInfo, layoutFormat = 'table', onChangeLayoutFormat }) => {
  const [showPreview, setShowPreview] = useState(true);
  const [isGeneratingDoc, setIsGeneratingDoc] = useState(false);

  // Helper: Clean raw AI result to remove conversational filler and specific artifacts
  const cleanResultText = (text: string, format: 'table' | 'no_table' = 'table'): string => {
    if (!text) return "";
    
    // Thu gọn mọi thẻ <table>...</table> nhiều dòng thành 1 dòng trước khi đóng gói bảng
    let clean = ensureFormulasAreProperLatex(text).replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, match => match.replace(/\r?\n+/g, ' '));
    clean = unwrapImageSolutionLayoutTables(clean, (tag) => Boolean(lookupCachedImage(tag)?.isPictogramIcon));

    // Đảm bảo tất cả hoạt động (đặc biệt Luyện tập và Vận dụng) đều nằm trong bảng 2 cột hoặc chuyển sang bố cục không chia cột
    if (format !== 'no_table') {
      clean = ensureAllActivitiesInTwoColumnTable(clean);
    } else {
      clean = convertTwoColumnActivityTablesToNoTable(clean);
    }

    // 0. Pre-clean and normalize image tags
    clean = clean.replace(/\[\s*H(?:ÌNH|INH)[\s_*<i></i>\/\\]*(?:ẢNH|ANH|VẼ|VE)?[\s_*<i></i>\/\\]*(?:GỐC|GOC)?[\s_*<i></i>\/\\]*[:_#\-]?\s*(\d+)\s*\]/gi, '[HINHANHGOC_$1]');
    clean = clean.replace(/\[\s*IMG[\s_*#\-]*(\d+)\s*\]/gi, '[HINHANHGOC_$1]');
    clean = clean.replace(/\[\s*IMAGE[\s_*#\-]*(\d+)\s*\]/gi, '[HINHANHGOC_$1]');
    clean = clean.replace(/\[\s*(?:HÌNH|HINH|HINHANH|HINHANHGOC)[\s_*#\-]*(\d+)\s*\]/gi, '[HINHANHGOC_$1]');

    // 1. Remove markdown code blocks
    clean = clean.replace(/^```markdown\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "");
    
    // 2. Remove HTML Anchors (Bookmarks artifacts from Word conversion) e.g., <a id="_Hlk147258080"></a>
    clean = clean.replace(/<a\s+id="[^"]*"><\/a>/gi, "");
    
    // 3. Remove stray empty heading lines
    if (format !== 'no_table') {
      clean = clean.replace(/(?:\n|^)[ \t]*[*_#\s]*[cd]\s*[\)\.:\-]?\s*(?:Sản\s*phẩm|Tổ\s*chức\s*thực\s*hiện|Tiến\s*trình\s*hoạt\s*động)[ \t]*:?[ \t]*(?=\n)/gi, '');
    }

    // 4. Clean all markdown hash subheadings (#####, ####, ###) into bold text to eliminate #####
    clean = clean.replace(/^(?:#{3,6})\s*(.*)$/gm, (match, p1) => {
        const trimmedP1 = p1.trim();
        if (!trimmedP1) return '';
        if (trimmedP1.startsWith('**') && trimmedP1.endsWith('**')) return trimmedP1;
        return `**${trimmedP1}**`;
    });
    clean = clean.replace(/#{3,6}/g, '');

    // 5. Remove all <u> and </u> tags (user requested NO underline for integrated content)
    clean = clean.replace(/<\/?u\s*>/gi, '');

    // 6. Convert any old blue color integration tags to red
    clean = clean.replace(/<span\s+style="color:\s*blue;?">/gi, '<span style="color: red;">');
    clean = clean.replace(/<font\s+color="blue">/gi, '<font color="red">');

    // 7. Normalize all integration tags to have * prefix
    clean = clean.replace(/(?:\[Tích hợp GDQP-?AN\]|\[Lồng ghép GDQP-?AN\])\s*:\s*/gi, '*Tích hợp Lồng ghép GDQP-AN: ');
    clean = clean.replace(/(?:\[Dành cho HSKT(?: hòa nhập)?\]|\*\[Dành cho HSKT(?: hòa nhập)?\]\*?)\s*:\s*/gi, '*Tích hợp giáo dục hòa nhập: ');
    clean = clean.replace(/(?:\[Tích hợp NLS\]|\[Tích hợp năng lực số\])\s*:\s*/gi, '*Tích hợp năng lực số: ');
    clean = clean.replace(/(?:\[Tích hợp AI\]|\[Tích hợp năng lực AI\])\s*:\s*/gi, '*Tích hợp năng lực AI: ');

    // 7b. Under Mục tiêu: Completely remove redundant "Tích hợp năng lực số:" or "Tích hợp năng lực AI:" under their respective headings
    // Handles all line break, bullet point, bold and span variations
    clean = clean.replace(/((?:[\*#\s]*(?:b\)|b\.|\-|\+|2\.)?\s*Năng\s*lực\s*số[^\n]*\n+)(?:\s*(?:[•\-\*]\s*)?(?:<span[^>]*>)?\*?\s*))(?:Tích\s*hợp\s*năng\s*lực\s*số|Tích\s*hợp\s*NLS)\s*[:：]\s*/gmi, '$1');
    clean = clean.replace(/((?:[\*#\s]*(?:c\)|c\.|\-|\+|3\.)?\s*Năng\s*lực\s*(?:trí\s*tuệ\s*nhân\s*tạo|AI)[^\n]*\n+)(?:\s*(?:[•\-\*]\s*)?(?:<span[^>]*>)?\*?\s*))(?:Tích\s*hợp\s*năng\s*lực\s*(?:trí\s*tuệ\s*nhân\s*tạo|AI)|Tích\s*hợp\s*AI)\s*[:：]\s*/gmi, '$1');

    // Additional safeguard: If anywhere in the text "b) Năng lực số" is immediately followed within the next lines by "Tích hợp năng lực số:"
    clean = clean.replace(/(b\)\s*Năng\s*lực\s*số\s*\(NLS\):?\s*\n+)(?:[•\-\*]\s*)?(?:<span[^>]*>)?\*?\s*Tích\s*hợp\s*năng\s*lực\s*số\s*[:：]\s*/gmi, '$1• <span style="color: red;">*');

    // 7c. Consolidate repeated "Tích hợp giáo dục hòa nhập" lines into 1 unified block with every line styled red
    clean = clean.replace(/(?:(?:<span[^>]*>)?\s*(?:[•\-\*]\s*)?\*?Tích\s*hợp\s*giáo\s*dục\s*hòa\s*nhập\s*(?:\((?:HS\s*)?khuyết\s*tật\s*([^)]+)\)|\s*:\s*(?:HS\s*|Học\s*sinh\s*)?khuyết\s*tật\s*([^:\n]+))\s*:?\s*([^<\n*]+)\*?(?:<\/span>)?\s*\n?)+/gmi, (match) => {
        const itemRegex = /(?:<span[^>]*>)?\s*(?:[•\-\*]\s*)?\*?Tích\s*hợp\s*giáo\s*dục\s*hòa\s*nhập\s*(?:\((?:HS\s*)?khuyết\s*tật\s*([^)]+)\)|\s*:\s*(?:HS\s*|Học\s*sinh\s*)?khuyết\s*tật\s*([^:\n]+))\s*:?\s*([^<\n*]+)\*?(?:<\/span>)?/gmi;
        const items: string[] = [];
        let m;
        while ((m = itemRegex.exec(match)) !== null) {
            const rawType = (m[1] || m[2] || '').trim();
            const content = (m[3] || '').trim();
            const cleanType = rawType.replace(/^(?:học\s*sinh\s*|hs\s*)/i, '').replace(/^khuyết\s*tật\s*/i, '').trim();
            const prefix = cleanType.toLowerCase() === 'chung' ? 'HS khuyết tật chung' : (cleanType.toLowerCase() === 'nghe' ? 'HS khuyết tật nghe' : (cleanType.toLowerCase() === 'vận động' || cleanType.toLowerCase() === 'van dong' ? 'HS khuyết tật vận động' : `HS khuyết tật ${cleanType}`));
            items.push(`  - ${prefix}: ${content}`);
        }
        if (items.length > 0) {
            return `<span style="color: red;">*Tích hợp giáo dục hòa nhập:</span>\n${items.map(it => `<span style="color: red;">*${it}*</span>`).join('\n')}\n`;
        }
        return match;
    });

    // 7d. REPOSITIONING GUARANTEE: Move any "Tích hợp giáo dục hòa nhập" in Section I (Mục tiêu) to the END of "3. Phẩm chất:"
    const phamChatRegex = /(\*\*(?:3\.\s*)?Phẩm\s*chất:?\*\*|(?:^|\n)\s*(?:3\.\s*)?Phẩm\s*chất:?)/i;
    const thietBiRegex = /(\*\*(?:II|2)\.\s*Thiết\s*bị\s*dạy\s*học[^\n]*\*\*|(?:^|\n)\s*(?:#{1,3}\s*)?(?:II|2)\.?\s*Thiết\s*bị\s*dạy\s*học)/i;
    const disBlockRegex = /(?:<span[^>]*>)?\s*(?:[•\-\*]\s*)?\*?Tích\s*hợp\s*giáo\s*dục\s*hòa\s*nhập[:\s\(][\s\S]*?(?:<\/span>|\*(?=\n\s*(?:\*\*|#|[1-3]\.|[a-e]\)\s*Năng\s*lực|\*?Tích\s*hợp\s*(?!giáo\s*dục\s*hòa\s*nhập)|\*?ATM\s*[1-8])))/i;

    const pcMatch = clean.match(phamChatRegex);
    const tbMatch = clean.match(thietBiRegex);
    const disMatch = clean.match(disBlockRegex);

    if (pcMatch && disMatch && pcMatch.index !== undefined && disMatch.index !== undefined) {
        // If the disability block appears BEFORE "3. Phẩm chất:" (e.g. under Năng lực)
        if (disMatch.index < pcMatch.index) {
            const rawDisBlock = disMatch[0];
            // Format block cleanly with each sub-item red
            const rawLines = rawDisBlock.replace(/<\/?span[^>]*>/gi, '').split('\n').map(l => l.trim()).filter(Boolean);
            const subItems: string[] = [];
            for (const line of rawLines) {
                if (/Tích\s*hợp\s*giáo\s*dục\s*hòa\s*nhập/i.test(line)) {
                    const inlineAfter = line
                      .replace(/^(?:[\*\-\+•\s]*)\*?Tích\s*hợp\s*giáo\s*dục\s*hòa\s*nhập(?:\s*\(([^)]+)\))?\s*:?\s*/i, (_m, paren) => paren ? `${paren}: ` : '')
                      .replace(/\*+$/, '')
                      .trim();
                    if (inlineAfter) {
                        const formattedInline = /^HS\s*khuyết\s*tật|^Học\s*sinh\s*khuyết\s*tật/i.test(inlineAfter)
                          ? inlineAfter
                          : `HS khuyết tật: ${inlineAfter}`;
                        subItems.push(`  - ${formattedInline}`);
                    }
                    continue;
                }
                let cleanLine = line.replace(/^\s*[\*\-\+•]\s*/, '').replace(/\*+$/, '').trim();
                if (cleanLine) {
                    if (!/^HS\s*khuyết\s*tật|^Học\s*sinh\s*khuyết\s*tật/i.test(cleanLine)) {
                        cleanLine = `HS khuyết tật: ${cleanLine}`;
                    }
                    subItems.push(`  - ${cleanLine}`);
                }
            }

            if (subItems.length > 0) {
                clean = clean.replace(rawDisBlock, '');
                const cleanFormattedDisBlock = `\n<span style="color: red;">*Tích hợp giáo dục hòa nhập:</span>\n${subItems.map(it => `<span style="color: red;">*${it}*</span>`).join('\n')}\n`;

                // Insert after 3. Phẩm chất (right before Section II. Thiết bị dạy học)
                const updatedTbMatch = clean.match(thietBiRegex);
                if (updatedTbMatch && updatedTbMatch.index !== undefined) {
                    clean = clean.slice(0, updatedTbMatch.index) + cleanFormattedDisBlock + '\n' + clean.slice(updatedTbMatch.index);
                } else {
                    // If Section II not found, insert after 3. Phẩm chất section content
                    clean = clean.replace(phamChatRegex, `$1\n${cleanFormattedDisBlock}`);
                }
            }
        }
    }

    // 8. Auto wrap uncolored integration lines with red span
    clean = clean.replace(/(?<!<span[^>]*>)(^\s*[\-\*•]?\s*\*Tích hợp[^\n<]+)/gm, '<span style="color: red;">$1</span>');
    clean = clean.replace(/(?<!<span[^>]*>)(^\s*[\-\*•]?\s*\*?ATM\s*[1-8]\s*[-–—]\s*\d\.\d\.[^\n<]+)/gmi, '<span style="color: red;">$1</span>');

    if (format !== 'no_table') {
      // 9. Đối với giáo án 2 cột: Bỏ hoàn toàn 2 mục "c) Sản phẩm" và "d) Tổ chức thực hiện" (không xóa nếu chứa dòng tích hợp)
      clean = clean.replace(/(?:\n|^)[ \t]*(?:\*\*)?[cd]\s*[\)\.:\-][ \t]*(?:Sản\s*phẩm|Tổ\s*chức\s*thực\s*hiện|Tiến\s*trình\s*hoạt\s*động)[ \t]*:?[ \t]*(?!.*Tích\s*hợp)[^\n|]*(?=\n|$)/gi, '');
      
      // Chuẩn hóa tiêu đề bảng 2 cột: Cột 1 là "Tổ chức thực hiện" và Cột 2 là "Sản phẩm"
      clean = clean.replace(/\|\s*(?:Hoạt\s*động\s*của\s*GV\s*và\s*HS\s*(?:\([^)]*\))?|Hoạt\s*động\s*của\s*giáo\s*viên\s*và\s*học\s*sinh|Tổ\s*chức\s*thực\s*hiện|Tổ\s*chức\s*hoạt\s*động)\s*\|\s*(?:Sản\s*phẩm\s*dự\s*kiến|Sản\s*phẩm\s*học\s*tập|Sản\s*phẩm|Kết\s*quả\s*hoạt\s*động|Kết\s*quả)\s*\|/gi, '| Tổ chức thực hiện | Sản phẩm |');

      // Chuyển toàn bộ các bức tranh, hình vẽ học liệu từ Cột 1 (Tổ chức thực hiện) sang Cột 2 (Sản phẩm)
      clean = moveImagesFromToChucToSanPham(clean);
    } else {
      // Dành riêng cho giáo án không kẻ bảng: Đảm bảo có đủ 4 mục a, b, c, d
      clean = clean.replace(/((?:^|\n)[ \t]*(?:\*\*)?c\)\s*Sản\s*phẩm:?[^\n]*\n+)(?![ \t]*(?:\*\*)?d\)\s*Tổ\s*chức\s*thực\s*hiện)([ \t]*[^\n]+)/gi, '$1\n**d) Tổ chức thực hiện:**\n\n$2');
    }


    // 10. Replace "IV. HƯỚNG DẪN TỰ HỌC VÀ DẶN DÒ VỀ NHÀ" and variants with "* Hướng dẫn về nhà"
    clean = clean.replace(/(?:^|\n)\s*(?:#{1,4}\s*)?(?:(?:IV|4|IV\.|4\.)\s*)?(?:HƯỚNG\s*DẪN\s*TỰ\s*HỌC\s*VÀ\s*DẶN\s*DÒ\s*VỀ\s*NHÀ|HƯỚNG\s*DẪN\s*TỰ\s*HỌC|HƯỚNG\s*DẪN\s*VỀ\s*NHÀ|DẶN\s*DÒ\s*VỀ\s*NHÀ|HƯỚNG\s*DẪN\s*HỌC\s*Ở\s*NHÀ|Hướng\s*dẫn\s*tự\s*học\s*và\s*dặn\s*dò\s*về\s*nhà|Hướng\s*dẫn\s*tự\s*học)[^\n]*/gi, '\n\n* Hướng dẫn về nhà');

    // 11. Remove duplicate top header metadata lines that may be extracted from the old file
    clean = clean.replace(/^(?:#+\s*)?Phụ\s*lục\s*(?:IV|4)\b[^\n]*\n?/gim, "");
    clean = clean.replace(/^(?:#+\s*)?Trường\s*:\s*[^\n]*\n?/gim, "");
    clean = clean.replace(/^(?:#+\s*)?Tổ\s*:\s*[^\n]*\n?/gim, "");
    clean = clean.replace(/^(?:#+\s*)?Họ\s*và\s*tên\s*giáo\s*viên\s*:\s*[^\n]*\n?/gim, "");
    clean = clean.replace(/^(?:#+\s*)?Giáo\s*viên\s*:\s*[^\n]*\n?/gim, "");

    // 12. Remove trailing duplicate signature placeholders if present in raw text
    clean = clean.replace(/(?:\n|^)\s*(?:(?:Người\s*kiểm\s*tra|Người\s*xây\s*dựng\s*kế\s*hoạch|Tổ\s*trưởng\s*chuyên\s*môn|Ký\s*duyệt\s*của\s*BGH)[\s\S]*)$/gi, '');

    // 13. Standardize Roman Numerals Sections to Bold and Sentence Case:
    // **I. Mục tiêu**, **II. Thiết bị dạy học và học liệu**, **III. Tiến trình dạy học**
    clean = clean.replace(/^(?:#+\s*)?(?:\*\*)?(?:I|1)\.?\s*(?:MỤC\s*TIÊU|Mục\s*tiêu|Mục\s*Tiêu)(?:\*\*)?\s*$/gmi, '**I. Mục tiêu**');
    clean = clean.replace(/^(?:#+\s*)?(?:\*\*)?(?:II|2)\.?\s*(?:THIẾT\s*BỊ\s*DẠY\s*HỌC\s*VÀ\s*HỌC\s*LIỆU|Thiết\s*bị\s*dạy\s*học\s*và\s*học\s*liệu|Thiết\s*bị\s*dạy\s*học)(?:\*\*)?\s*$/gmi, '**II. Thiết bị dạy học và học liệu**');
    clean = clean.replace(/^(?:#+\s*)?(?:\*\*)?(?:III|3)\.?\s*(?:TIẾN\s*TRÌNH\s*DẠY\s*HỌC|Tiến\s*trình\s*dạy\s*học|Tiến\s*trình\s*bài\s*dạy)(?:\*\*)?\s*$/gmi, '**III. Tiến trình dạy học**');

    // 14. Auto bold main subheadings (1. Kiến thức, 2. Năng lực, 3. Phẩm chất, 1. Thiết bị dạy học, 2. Học liệu, 1. Giáo viên, 2. Học sinh)
    clean = clean.replace(/^(?:\*\*)?([1-3]\.\s*Kiến\s*thức:?)(?:\*\*)?/gmi, (m, p1) => `**${p1.endsWith(':') ? p1 : p1 + ':'}**`);
    clean = clean.replace(/^(?:\*\*)?([1-3]\.\s*Năng\s*lực:?)(?:\*\*)?/gmi, (m, p1) => `**${p1.endsWith(':') ? p1 : p1 + ':'}**`);
    clean = clean.replace(/^(?:\*\*)?([1-3]\.\s*Phẩm\s*chất:?)(?:\*\*)?/gmi, (m, p1) => `**${p1.endsWith(':') ? p1 : p1 + ':'}**`);
    clean = clean.replace(/^(?:\*\*)?([1-2]\.\s*Thiết\s*bị\s*dạy\s*học:?)(?:\*\*)?/gmi, (m, p1) => `**${p1.endsWith(':') ? p1 : p1 + ':'}**`);
    clean = clean.replace(/^(?:\*\*)?([1-2]\.\s*Học\s*liệu:?)(?:\*\*)?/gmi, (m, p1) => `**${p1.endsWith(':') ? p1 : p1 + ':'}**`);
    clean = clean.replace(/^(?:\*\*)?([1-2]\.\s*Giáo\s*viên:?)(?:\*\*)?/gmi, (m, p1) => `**${p1.endsWith(':') ? p1 : p1 + ':'}**`);
    clean = clean.replace(/^(?:\*\*)?([1-2]\.\s*Học\s*sinh:?)(?:\*\*)?/gmi, (m, p1) => `**${p1.endsWith(':') ? p1 : p1 + ':'}**`);

    // 15. Auto bold activities (1. Hoạt động 1: Khởi động..., Hoạt động 1: Khởi động..., 2. Hoạt động 2:...)
    clean = clean.replace(/^(?:\*\*)?((?:\d+\.\s*)?Hoạt\s*động\s*\d+\s*:[^\n]*?)(?:\*\*)?$/gmi, (m, p1) => {
        const t = p1.replace(/^\*\*/, '').replace(/\*\*$/, '').trim();
        return `**${t}**`;
    });

    // 16. Auto bold sub-steps (a) Mục tiêu:, b) Nội dung:, c) Sản phẩm:, d) Tổ chức thực hiện:)
    clean = clean.replace(/^(?:\*\*)?([a-d]\)\s*(?:Mục\s*tiêu|Nội\s*dung|Sản\s*phẩm|Tổ\s*chức\s*thực\s*hiện):?)(?:\*\*)?/gmi, (m, p1) => `**${p1.endsWith(':') ? p1 : p1 + ':'}**`);
    clean = clean.replace(/^(?:\*\*)?([a-c]\)\s*Năng\s*lực[^\n:]*:?)(?:\*\*)?/gmi, (m, p1) => `**${p1.endsWith(':') ? p1 : p1 + ':'}**`);


    // 17. Chuẩn hóa đồng nhất Bước 1..4: đúng 1 dấu * ở cạnh và nhãn in đậm (* **Bước X: ...:**)
    clean = clean.replace(/([^\n]*?)\*{3,}\s*(?=\*?Bước\s*[1-4]\b)/gi, '$1\n');
    clean = clean.split(/\r?\n/).map(ln => {
      if (ln.trim().startsWith('|') && /Bước\s*[1-4]\s*:/i.test(ln)) {
        const splitLn = splitMergedStepsInCell(ln);
        const rawCells = splitLn.split('|');
        if (rawCells.length === 4 && rawCells[0].trim() === '' && rawCells[3].trim() === '') {
          const relocated = relocateAndSanitizeActivityCells(rawCells[1], rawCells[2]);
          return `| ${relocated.col1Text} | ${relocated.col2Text} |`;
        }
        return rawCells.map(cell => {
          if (!cell.trim() || !/Bước\s*[1-4]\s*:/i.test(cell)) return cell;
          return ' ' + cell.split(/<br\s*\/?>/gi).map(p => {
            const pt = p.trim();
            return /^[\s\*\-\+•_]*Bước\s*[1-4]\s*:/i.test(pt) ? normalizeStepFormatting(pt) : repairLineBoldDelimiters(pt);
          }).join('<br>') + ' ';
        }).join('|');
      }
      if (/^[\s\*\-\+•_]*Bước\s*[1-4]\s*:/i.test(ln.trim())) {
        return normalizeStepFormatting(ln);
      }
      return ln;
    }).join('\n');

    // Clean NLS brackets: e.g. [1.1.TC1a] -> 1.1.TC1a (excluding image tags)
    clean = clean.replace(/\[(?!(?:HINHANHGOC|HINH|IMG|IMAGE|HÌNH))([\d\.]+[\.A-Z0-9a-z]+)\]/gi, '$1');
    
    // Remove slash-escaped asterisks often generated by AI
    clean = clean.replace(/\\\*/g, '*');
    
    // Fallback: Convert common HTML tags to Markdown just in case AI ignores instructions
    clean = clean.replace(/<strong>(.*?)<\/strong>/gi, '**$1**');
    clean = clean.replace(/<b>(.*?)<\/b>/gi, '**$1**');
    clean = clean.replace(/<em>(.*?)<\/em>/gi, '*$1*');
    clean = clean.replace(/<i>(.*?)<\/i>/gi, '*$1*');
    clean = clean.replace(/<li>(.*?)<\/li>/gi, '- $1');
    clean = clean.replace(/<ul>|<\/ul>|<ol>|<\/ol>/gi, '');
    clean = clean.replace(/<p>(.*?)<\/p>/gi, '$1\n');
    
    // 8. Remove common AI intros
    const lines = clean.split('\n');
    if (lines.length > 0) {
        const firstLine = lines[0].trim().toLowerCase();
        const introPatterns = [
            "dưới đây là", "sau đây là", "đây là", "kết quả", 
            "here is", "sure, here", "giáo án đã được", 
            "bản giáo án", "nội dung giáo án", "chào bạn"
        ];
        
        if (firstLine.length < 100 && introPatterns.some(p => firstLine.includes(p))) {
             lines.shift(); 
             if (lines.length > 0 && lines[0].trim() === "") lines.shift(); 
        }
    }
    let joinedClean = lines.join('\n').trim();
    if (format === 'no_table') {
      joinedClean = convertTwoColumnActivityTablesToNoTable(joinedClean);
      joinedClean = joinedClean.split(/\r?\n/).map(ln => (
        /^[\s\*\-\+•_]*Bước\s*[1-4]\s*:/i.test(ln.trim()) ? normalizeStepFormatting(ln.trim()) : ln
      )).join('\n');
    }
    joinedClean = joinedClean.replace(/(\[[A-Z0-9_À-Ỹà-ỹ]+\])(?:[ \t]*(?:<br\s*\/?>|\r?\n)+[ \t]*(?=\1\b))+/gi, (full, tag) => {
      return lookupCachedImage(tag)?.isPictogramIcon ? full.replace(/(?:<br\s*\/?>|\r?\n)+/gi, ' ').replace(/\s{2,}/g, ' ') : full;
    });
    return ensureFormulasAreProperLatex(joinedClean);
  };

  const safeResult = useMemo(() => {
    if (!result) return null;
    if (loading) return result;
    return cleanResultText(result, layoutFormat);
  }, [result, loading, layoutFormat]);

  // Helper: Convert base64 to buffer for docx safely
  const base64DataURLToArrayBuffer = (dataURL: string): Uint8Array => {
    try {
      if (!dataURL || typeof dataURL !== 'string') return new Uint8Array(0);
      const commaIndex = dataURL.indexOf(',');
      const base64 = commaIndex >= 0 ? dataURL.substring(commaIndex + 1) : dataURL;
      const cleanBase64 = base64.replace(/[^A-Za-z0-9+/=]/g, '').trim();
      if (!cleanBase64) return new Uint8Array(0);
      const binary_string = window.atob(cleanBase64);
      const len = binary_string.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
          bytes[i] = binary_string.charCodeAt(i);
      }
      return bytes;
    } catch (err) {
      console.error("Error decoding base64DataURLToArrayBuffer:", err);
      return new Uint8Array(0);
    }
  };

  // Helper: Format raw text segments into Docx TextRuns
  const createTextRuns = (content: string, styles: any): any[] => {
      const segRuns: any[] = [];
      const segments = content.split(/<br\s*\/?>/gi);
      segments.forEach((seg, index) => {
          if (index > 0) {
              segRuns.push(new TextRun({ text: "", break: 1 }));
          }
          if (seg) {
              // Hỗ trợ bắt tất cả các biến thể gắn thẻ ảnh [HINHANHGOC_1], [HINH_ANH_GOC_1], [IMG1], [Hình 1], [Biểu đồ 1], ![...](...), <img ...> và công thức $...$ / $$...$$
              const parts = seg.split(/(\[[^\]\n]*?(?:HINHANHGOC|HINH_ANH_GOC|HINH_ANH|HINHANH|HÌNH_ẢNH_GỐC|HÌNH_ẢNH|HÌNH_VẼ_GỐC|HÌNH_VẼ|HÌNH_MINH_HỌA|HÌNH|HINH|IMG|IMAGE|ẢNH_GỐC|ẢNH|ANH|SƠ_ĐỒ|SO_DO|BIỂU_ĐỒ|BIEU_DO|ĐỒ_THỊ|DO_THI|TRANH_ẢNH|TRANH|Hình\s*ảnh\s*gốc|Hình\s*ảnh|Hình\s*vẽ\s*gốc|Hình\s*vẽ|Hình\s*minh\s*họa|Hình|Ảnh\s*gốc|Ảnh\s*minh\s*họa|Ảnh|Biểu\s*đồ|Đồ\s*thị|Tranh\s*ảnh|Tranh\s*vẽ|Tranh|Sơ\s*đồ|Hinh\s*anh|Hinh\s*ve|Hinh|Anh|So\s*do)[\s_:.\-0-9a-zA-ZÀ-ỹ*]*\]|!\[[^\]]*\]\([^)]+\)|<img\b[^>]*>|\$\$[\s\S]*?\$\$|\$[^\$\n\r]+?\$)/gi);
              parts.forEach(part => {
                 if (!part) return;

                 if ((part.startsWith('$$') && part.endsWith('$$') && part.length > 4) ||
                     (part.startsWith('$') && part.endsWith('$') && part.length > 2)) {
                     const omml = parseLatexToDocxMath(part, { size: styles.size || 28, color: styles.color });
                     if (omml) {
                         segRuns.push(omml);
                         return;
                     }
                     segRuns.push(new TextRun({ text: part.trim(), font: "Times New Roman", size: styles.size || 28, italics: true, color: styles.color }));
                     return;
                 }
                 
                 let isImgTag = (part.startsWith('[') && part.endsWith(']') && /(?:HINHANHGOC|HINH_ANH_GOC|HINH_ANH|HINHANH|HÌNH_ẢNH_GỐC|HÌNH_ẢNH|HÌNH_VẼ_GỐC|HÌNH_VẼ|HÌNH_MINH_HỌA|HÌNH|HINH|IMG|IMAGE|ẢNH_GỐC|ẢNH|ANH|SƠ_ĐỒ|SO_DO|BIỂU_ĐỒ|BIEU_DO|ĐỒ_THỊ|DO_THI|TRANH_ẢNH|TRANH|Hình|Ảnh|Biểu\s*đồ|Đồ\s*thị|Tranh|Sơ\s*đồ|Hinh|Anh|So\s*do)/i.test(part)) ||
                                  (part.startsWith('![') && part.includes(')')) ||
                                  /^<img\b/i.test(part);

                 // Tuyệt đối không coi công thức toán học, phân số, MathType là thẻ ảnh
                 if (!/^<img\b/i.test(part) && /MATH|CÔNG_THỨC|PHÂN_SỐ|\d+\/\d+|\$|\\frac/i.test(part)) {
                     isImgTag = false;
                 }

                 if (isImgTag) {
                     const isHtmlImg = /^<img\b/i.test(part);
                     const htmlSrcMatch = isHtmlImg ? part.match(/src=["']([^"']+)["']/i) : null;
                     const htmlNumMatch = isHtmlImg ? part.match(/data-img-num=["'](\d+)["']/i) : null;
                     const htmlAltMatch = isHtmlImg ? part.match(/alt=["']([^"']*)["']/i) : null;
                     const mdMatch = part.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
                     const cleanPart = part.replace(/^[*_~`#\s]+|[*_~`#\s:.\-]+$/g, '');
                     const rawId = (htmlSrcMatch ? htmlSrcMatch[1] : (mdMatch ? mdMatch[2] : cleanPart.replace(/^!\[|^\[|\]$|\)$/g, ''))).trim();
                     console.log("[DOCX Render] Trying to embed image tag:", rawId.slice(0, 60));
                     
                     const numMatch = (htmlNumMatch ? htmlNumMatch[1] : (mdMatch ? `${mdMatch[1]} ${mdMatch[2]}` : cleanPart)).match(/\d+/);
                     const num = numMatch ? numMatch[0] : '1';
                     const cachedImg =
                       (htmlSrcMatch ? lookupCachedImage(htmlSrcMatch[1]) : null) ||
                       (htmlAltMatch ? lookupCachedImage(htmlAltMatch[1]) : null) ||
                       (mdMatch ? (lookupCachedImage(mdMatch[2]) || lookupCachedImage(mdMatch[1])) : null) ||
                       lookupCachedImage(cleanPart) ||
                       lookupCachedImage(`HINHANHGOC_${num}`) ||
                       lookupCachedImage(num);

                     if (cachedImg?.isMathFormula || cachedImg?.latex || /CONG_THUC|MATH/i.test(cleanPart)) {
                          const formulaText = cachedImg?.latex || "";
                          if (formulaText) {
                              const omml = parseLatexToDocxMath(formulaText, { size: styles.size || 28, color: styles.color });
                              if (omml) {
                                  segRuns.push(omml);
                              } else {
                                  segRuns.push(new TextRun({ text: ` ${formulaText} `, font: "Times New Roman", size: styles.size || 28 }));
                              }
                          }
                          return;
                     }

                     if (cachedImg && cachedImg.dataUrl) {
                          try {
                              console.log("[DOCX Render] Success embed image:", rawId.slice(0, 60));
                              const buffer = base64DataURLToArrayBuffer(cachedImg.dataUrl);
                              if (buffer && buffer.length > 0) {
                                  const isIcon = Boolean(cachedImg.isPictogramIcon) || (
                                      Boolean(cachedImg.width && cachedImg.height) &&
                                      cachedImg.width <= 45 &&
                                      cachedImg.height <= 45
                                  );
                                  let renderW = Math.round(isIcon ? (cachedImg.width || 20) : (cachedImg.width || 250));
                                  let renderH = Math.round(isIcon ? (cachedImg.height || 20) : (cachedImg.height || 180));
                                  if (!isIcon && renderW > 260) {
                                      renderH = Math.round(renderH * (260 / renderW));
                                      renderW = 260;
                                  }
                                  segRuns.push(new ImageRun({
                                      data: buffer,
                                      transformation: {
                                          width: isIcon ? Math.min(Math.max(renderW, 16), 22) : Math.min(Math.max(renderW, 60), 260),
                                          height: isIcon ? Math.min(Math.max(renderH, 16), 22) : Math.min(Math.max(renderH, 50), 240),
                                      }
                                  }) as any);
                              } else {
                                  throw new Error("Empty image buffer");
                              }
                          } catch (e) {
                              console.error("[DOCX Render] Failed to embed image:", rawId, e);
                              segRuns.push(new TextRun({ text: `[HÌNH VẼ GỐC ${num}]`, color: "4F46E5", font: "Times New Roman", size: 28, italics: true }));
                          }
                     } else {
                         console.warn("[DOCX Render] Image NOT found in cache:", rawId);
                         segRuns.push(new TextRun({ text: `[HÌNH VẼ GỐC ${num}]`, color: "4F46E5", font: "Times New Roman", size: 28, italics: true }));
                     }
                 } else {
                     let unescapedSeg = part
                         .replace(/&amp;/g, '&')
                         .replace(/&quot;/g, '"')
                         .replace(/&#39;/g, "'");

                     unescapedSeg = unescapedSeg.replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '');
                     unescapedSeg = repairRacToFrac(unescapedSeg);
                     unescapedSeg = unescapedSeg.replace(/\*\*/g, '');

                     // Use inherited color if available
                     const runOptions: any = {
                         text: unescapedSeg,
                         bold: styles.bold,
                         italics: styles.italics,
                         underline: styles.underline ? { type: UnderlineType.SINGLE } : undefined,
                         subScript: styles.subScript,
                         superScript: styles.superScript,
                         font: "Times New Roman",
                         size: styles.size || 28, // 14pt
                     };
                     
                     if (styles.color) {
                         runOptions.color = styles.color;
                     }

                     segRuns.push(new TextRun(runOptions));
                 }
              });
          }
      });
      return segRuns;
  };

  // Helper: Recursive parser to handle inline formatting without overlapping regex issues
  const parseTextWithFormatting = (text: string, inheritedStyles: any = {}): any[] => {
    const runs: any[] = [];
    // Prioritize Image tags and HTML tags OVER markdown to prevent `_` or `*` from breaking image tags or tag pairs.
    const regex = /(\[[^\]\n]*?(?:HINHANHGOC|HINH_ANH_GOC|HINH_ANH|HINHANH|IMG|IMAGE|HÌNH_ẢNH_GỐC|HÌNH_ẢNH|HÌNH_VẼ_GỐC|HÌNH_VẼ|HÌNH_MINH_HỌA|HÌNH|HINH|ẢNH_GỐC|ẢNH|ANH|SƠ_ĐỒ|SO_DO|BIỂU_ĐỒ|BIEU_DO|ĐỒ_THỊ|DO_THI|TRANH_ẢNH|TRANH|Hình\s*ảnh\s*gốc|Hình\s*ảnh|Hình\s*vẽ\s*gốc|Hình\s*vẽ|Hình\s*minh\s*họa|Hình|Ảnh\s*gốc|Ảnh\s*minh\s*họa|Ảnh|Biểu\s*đồ|Đồ\s*thị|Tranh\s*ảnh|Tranh\s*vẽ|Tranh|Sơ\s*đồ|Hinh\s*anh|Hinh\s*ve)[\s_:.\-0-9a-zA-ZÀ-ỹ*]*\]|!\[[^\]]*\]\([^)]+\)|<img\b[^>]*>|\$\$[\s\S]*?\$\$|\$[^\$\n\r]+?\$|<span\s+[^>]*style="[^"]*color:\s*(?:red|#ff0000|#f00|#FF0000)[^"]*"[^>]*>[\s\S]*?<\/span>|<span\s+style="color:\s*red;?">[\s\S]*?<\/span>|<font\s+[^>]*color="?(?:red|#ff0000|#f00|#FF0000)"?[^>]*>[\s\S]*?<\/font>|<font\s+color="red">[\s\S]*?<\/font>|<span\s+[^>]*style="[^"]*color:\s*blue;?"[^>]*>[\s\S]*?<\/span>|<font\s+[^>]*color="blue"[^>]*>[\s\S]*?<\/font>|<sub\s*>[\s\S]*?<\/sub\s*>|<sup\s*>[\s\S]*?<\/sup\s*>|\*\*(?:(?!\*\*).)+?\*\*|(?<!\*)\*(?!\*)[^\*\n\r]+(?<!\*)\*(?!\*)|_[^_\n]+_)/gi;
    const parts = text.split(regex);

    parts.forEach(part => {
        if (!part) return;
        const lowerPart = part.toLowerCase();
        
        let matchStyles = { ...inheritedStyles };
        let innerText = part;
        let isMatched = false;

        // Auto color red if contains integration indicator
        if (!matchStyles.color && (
            isIntegrationLine(part) ||
            lowerPart.includes('*tích hợp') || 
            lowerPart.includes('tích hợp năng lực') || 
            lowerPart.includes('an toàn mạng') ||
            /\batm\s*[1-8]\b/i.test(part) ||
            lowerPart.includes('tích hợp giáo dục hòa nhập') || 
            lowerPart.includes('tích hợp lồng ghép gdqp') ||
            lowerPart.includes('tích hợp stem')
        )) {
            matchStyles.color = "FF0000";
        }

        // 1. If it is an image tag, render it directly as an image without breaking into italics
        if ((part.startsWith('[') && part.endsWith(']') && /(?:HINHANHGOC|HINH_ANH_GOC|HINH_ANH|HINHANH|IMG|IMAGE|HÌNH_ẢNH_GỐC|HÌNH_ẢNH|HÌNH_VẼ_GỐC|HÌNH_VẼ|HÌNH_MINH_HỌA|HÌNH|HINH|ẢNH_GỐC|ẢNH|ANH|SƠ_ĐỒ|SO_DO|BIỂU_ĐỒ|BIEU_DO|ĐỒ_THỊ|DO_THI|TRANH_ẢNH|TRANH|Hình|Ảnh|Biểu\s*đồ|Đồ\s*thị|Tranh|Sơ\s*đồ|Hinh|Anh)/i.test(part)) ||
            (part.startsWith('![') && part.includes(')')) ||
            /^<img\b/i.test(part)) {
            runs.push(...createTextRuns(part, matchStyles));
            return;
        } else if (part.startsWith('$$') && part.endsWith('$$')) {
            runs.push(...createTextRuns(part, matchStyles));
            return;
        } else if (part.startsWith('$') && part.endsWith('$') && part.length > 1) {
            runs.push(...createTextRuns(part, matchStyles));
            return;
        } else if (lowerPart.startsWith('<span') && (lowerPart.includes('red') || lowerPart.includes('blue') || lowerPart.includes('#ff0000') || lowerPart.includes('#f00'))) {
            innerText = part.replace(/^<span[^>]*>|<\/span>$/gi, '');
            matchStyles.color = "FF0000";
            isMatched = true;
        } else if (lowerPart.startsWith('<font') && (lowerPart.includes('red') || lowerPart.includes('blue') || lowerPart.includes('#ff0000') || lowerPart.includes('#f00'))) {
            innerText = part.replace(/^<font[^>]*>|<\/font>$/gi, '');
            matchStyles.color = "FF0000";
            isMatched = true;
        } else if (lowerPart.startsWith('<sub') && lowerPart.endsWith('</sub>')) {
            innerText = part.replace(/^<sub\s*>|<\/sub\s*>$/gi, '');
            matchStyles.subScript = true;
            isMatched = true;
        } else if (lowerPart.startsWith('<sup') && lowerPart.endsWith('</sup>')) {
            innerText = part.replace(/^<sup\s*>|<\/sup\s*>$/gi, '');
            matchStyles.superScript = true;
            isMatched = true;
        } else if (part.startsWith('**') && part.endsWith('**')) {
            innerText = part.slice(2, -2);
            matchStyles.bold = true;
            isMatched = true;
        } else if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
             innerText = part.slice(1, -1);
             matchStyles.italics = true;
             isMatched = true;
        } else if (part.startsWith('_') && part.endsWith('_') && part.length > 2) {
             innerText = part.slice(1, -1);
             matchStyles.italics = true;
             isMatched = true;
        }

        if (isMatched) {
             runs.push(...parseTextWithFormatting(innerText, matchStyles));
        } else {
             runs.push(...createTextRuns(part, matchStyles));
        }
    });

    return runs;
  };

  // Helper: Smart split for markdown tables that ignores pipes inside math formulas ($...$)
  const smartSplitTableLine = (line: string): string[] => {
      const cells: string[] = [];
      let currentCell = '';
      let inMath = false;
      let inDoubleMath = false;

      for (let i = 0; i < line.length; i++) {
          const char = line[i];
          const nextChar = line[i + 1];

          if (char === '\\' && nextChar === '|') {
              currentCell += '|';
              i++; // skip next |
          } else if (char === '$' && nextChar === '$') {
              inDoubleMath = !inDoubleMath;
              currentCell += '$$';
              i++; // skip next $
          } else if (char === '$' && !inDoubleMath) {
              inMath = !inMath;
              currentCell += '$';
          } else if (char === '|' && !inMath && !inDoubleMath) {
              cells.push(currentCell);
              currentCell = '';
          } else {
              currentCell += char;
          }
      }
      cells.push(currentCell);
      return cells;
  };

  const parseHtmlTableToDocx = (htmlTable: string, baseStyles: any): Table => {
      let docxRows: TableRow[] = [];
      try {
          const doc = new DOMParser().parseFromString(htmlTable, "text/html");
          const tableNode = doc.querySelector("table");
          let tableFontSize = 28; // default 14pt -> 28 half-points
          if (tableNode?.style?.fontSize) {
              const ptMatch = tableNode.style.fontSize.match(/(\d+)/);
              if (ptMatch) {
                  tableFontSize = parseInt(ptMatch[1], 10) * 2;
              }
          }

          // Only get rows that belong to this table directly (skip rows in nested tables)
          const trs = tableNode 
              ? Array.from(tableNode.children).flatMap(child => 
                  child.tagName === 'TR' ? [child] : Array.from(child.children).filter(c => c.tagName === 'TR')
                ) 
              : Array.from(doc.querySelectorAll("tr"));
          
          const rowColCounts = trs.map(tr => Array.from(tr.children).filter(c => c.tagName === 'TD' || c.tagName === 'TH').length);
          const maxCols = Math.max(1, ...rowColCounts);

          docxRows = trs.map((tr, rowIndex) => {
              const cells = Array.from(tr.children).filter(c => c.tagName === 'TD' || c.tagName === 'TH');
              if (cells.length === 0) return null;

              const hasExplicitTh = cells.some(c => c.tagName === 'TH');
              const rowHtmlText = cells.map(c => c.innerHTML || '').join(' ');
              const isPictogramRow = /\[(?:HINHANHGOC|IMG|HÌNH|BIỂU_ĐỒ|TRANH)|<img\b/i.test(rowHtmlText);
              const isHeaderRow = hasExplicitTh || (rowIndex === 0 && !isPictogramRow);

              return new TableRow({
                  children: cells.map(td => {
                      let cellFontSize = tableFontSize;
                      const htmlTd = td as HTMLElement;
                      if (htmlTd.style.fontSize) {
                          const ptMatch = htmlTd.style.fontSize.match(/(\d+)/);
                          if (ptMatch) {
                              cellFontSize = parseInt(ptMatch[1], 10) * 2;
                          }
                      }
                      
                      const cellStyles = { ...baseStyles, size: cellFontSize, bold: isHeaderRow || baseStyles.bold };
                      let text = td.innerHTML || "";
                      text = text
                          .replace(/<\/?(?:b|strong)\b[^>]*>/gi, '**')
                          .replace(/<\/?(?:i|em)\b[^>]*>/gi, '')
                          .replace(/<p\b[^>]*>/gi, '')
                          .replace(/<\/p>/gi, '<br>')
                          .replace(/<\/?div\b[^>]*>/gi, '<br>')
                          .replace(/&nbsp;/gi, ' ');
                      const widthAttr = td.getAttribute("width") || htmlTd.style.width;
                      const cellWidth = widthAttr
                          ? (widthAttr.includes("%")
                              ? { size: parseFloat(widthAttr || "0"), type: WidthType.PERCENTAGE }
                              : { size: parseFloat(widthAttr || "0") * 15, type: WidthType.DXA })
                          : { size: Math.floor(100 / Math.max(1, maxCols)), type: WidthType.PERCENTAGE };
                      return new TableCell({
                          children: parseDocxCellContent(text.trim(), cellStyles, isHeaderRow) as any,
                          width: cellWidth,
                          margins: { top: 60, bottom: 60, left: 100, right: 100 },
                          borders: {
                              top: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                              bottom: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                              left: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                              right: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                          },
                      });
                  })
              });
          }).filter((row): row is TableRow => row !== null);
      } catch (e) {
          console.error("Failed to parse HTML table", e);
      }
      
      if (docxRows.length === 0) {
          docxRows.push(new TableRow({ children: [new TableCell({ children: [new Paragraph("")] })] }));
      }
      
      return new Table({
          rows: docxRows,
          width: { size: 100, type: WidthType.PERCENTAGE },
          layout: TableLayoutType.FIXED,
      });
  };

  const parseDocxCellContent = (cellText: string, baseStyles: any, isHeaderRow: boolean): any[] => {
      const normalizedCellText = unwrapImageSolutionLayoutTables(
          cellText,
          (tag) => Boolean(lookupCachedImage(tag)?.isPictogramIcon)
      );
      const tableRegex = /<table[^>]*>[\s\S]*?<\/table>/gi;
      const parts = normalizedCellText.split(tableRegex);
      const matches = normalizedCellText.match(tableRegex);
      
      const children: any[] = [];
      let matchIdx = 0;
      
      parts.forEach((part, index) => {
          if (part.trim() || parts.length === 1) {
              const normalizedLines = part
                .split(/<br\s*\/?>|\r?\n/gi)
                .map(ln => ln.trim())
                .filter(Boolean)
                .map(ln => sanitizeMathAcrossText(repairLineBoldDelimiters(ln)));
              const sanitizedPart = normalizedLines.join('<br>') || ' ';
              children.push(new Paragraph({
                    children: parseTextWithFormatting(sanitizedPart, baseStyles),
                    spacing: { before: 120, after: 0, line: 240, lineRule: LineRuleType.AUTO },
                    indent: { firstLine: 0, left: 0, right: 0 },
                    alignment: isHeaderRow ? AlignmentType.CENTER : AlignmentType.LEFT
              }));
          }
          if (matches && matchIdx < matches.length && index < parts.length - 1) {
              const htmlTable = matches[matchIdx];
              matchIdx++;
              children.push(parseHtmlTableToDocx(htmlTable, baseStyles));
          }
      });
      
      return children;
  };

  // Helper: Reconstruct sub-table or join extra cells in 2-column activity tables
  const reconstructCellWithSubTables = (rawCells: string[]): string => {
      if (rawCells.length === 0) return '';
      if (rawCells.length === 1) return rawCells[0] || '';

      // Check if there are markdown table separator/alignment tokens (:---, ---, :---:)
      const sepIndices: number[] = [];
      rawCells.forEach((c, idx) => {
          if (/^:?-{2,}:?$/.test(c.trim()) || /^:?-+:?$/.test(c.trim())) {
              sepIndices.push(idx);
          }
      });

      if (sepIndices.length > 0) {
          const firstSep = sepIndices[0];
          let sepCount = 1;
          while (sepCount < sepIndices.length && sepIndices[sepCount] === firstSep + sepCount) {
              sepCount++;
          }

          const subCols = sepCount;
          const headerStart = firstSep - subCols;

          if (headerStart >= 0) {
              const beforeText = rawCells.slice(0, headerStart).join(' ').trim();
              const subHeaders = rawCells.slice(headerStart, firstSep);
              
              let dataIdx = firstSep + subCols;
              const subRows: string[][] = [];
              
              while (dataIdx + subCols <= rawCells.length) {
                  const candidateRow = rawCells.slice(dataIdx, dataIdx + subCols);
                  subRows.push(candidateRow);
                  dataIdx += subCols;
                  if (dataIdx < rawCells.length && dataIdx + subCols > rawCells.length) {
                      break;
                  }
              }

              const afterText = rawCells.slice(dataIdx).join(' ').trim();

              let htmlSubTable = `<table border="1" style="width: 100%; border-collapse: collapse; font-size: 10pt; margin: 6px 0;">`;
              htmlSubTable += `<tr>${subHeaders.map(h => `<th style="border: 1px solid black; padding: 4px; text-align: center; background-color: #f8fafc;">${h.trim()}</th>`).join('')}</tr>`;
              subRows.forEach(r => {
                  htmlSubTable += `<tr>${r.map(d => `<td style="border: 1px solid black; padding: 4px; text-align: center;">${d.trim()}</td>`).join('')}</tr>`;
              });
              htmlSubTable += `</table>`;

              let result = '';
              if (beforeText) result += beforeText + '<br>';
              result += htmlSubTable;
              if (afterText) result += '<br>' + afterText;
              return unwrapImageSolutionLayoutTables(result, (tag) => Boolean(lookupCachedImage(tag)?.isPictogramIcon));
          }
      }

      // Default: join multiple cells with <br>
      return rawCells.join('<br>');
  };

  // Helper: Create Docx Table from Markdown lines
  const createTableFromMarkdown = (tableLines: string[]): Table | null => {
    try {
        const validLines = tableLines.filter(line => !line.match(/^\|?\s*[-:]+[-|\s:]*\|?\s*$/));
        if (validLines.length === 0) return null;
        
        const parsedRows = validLines.map(line => {
            let cells = smartSplitTableLine(line);
            if (line.trim().startsWith('|') && cells.length > 0 && cells[0].trim() === '') cells.shift();
            if (line.trim().endsWith('|') && cells.length > 0 && cells[cells.length - 1].trim() === '') cells.pop();
            return cells;
        });

        if (parsedRows.length === 0) return null;

        // Check if this is a 2-column Activity Table (Phụ lục 4).
        // Không gom các bảng dữ liệu / biểu đồ tranh 2 cột thông thường (vd: | Lớp | Số cây |) thành bảng hoạt động!
        const headerRow0 = parsedRows[0];
        const hasActivityHeader =
            /(?:tổ\s*chức\s*thực\s*hiện|hoạt\s*động\s*của\s*(?:gv|giáo\s*viên)|hoạt\s*động\s*dạy\s*học)/i.test(headerRow0[0] || '') ||
            /(?:sản\s*phẩm|kết\s*quả\s*hoạt\s*động)/i.test(headerRow0[1] || '');
        const hasStepRows = parsedRows.slice(1).some(r => /\bBước\s*[1-4]\s*:/i.test(r[0] || ''));
        const isActivityTable = headerRow0.length === 2 && (hasActivityHeader || hasStepRows);

        if (isActivityTable) {
            // Chuẩn hóa bảng 2 cột:
            // HÀNG 1: Tiêu đề "Tổ chức thực hiện" | "Sản phẩm"
            // HÀNG 2: Gộp toàn bộ các bước 1, 2, 3, 4 vào 1 ô duy nhất ở Cột 1; Toàn bộ kết quả ở Cột 2
            
            const headerRow = new TableRow({
                children: [
                    new TableCell({
                        children: parseDocxCellContent("Tổ chức thực hiện", { bold: true }, true) as any,
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        borders: {
                            top: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            bottom: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            left: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            right: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                        },
                    }),
                    new TableCell({
                        children: parseDocxCellContent("Sản phẩm", { bold: true }, true) as any,
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        borders: {
                            top: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            bottom: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            left: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            right: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                        },
                    }),
                ]
            });

            // Gộp tất cả các hàng dữ liệu thành 1 hàng duy nhất
            const dataRows = parsedRows.slice(1);
            let combinedCol0Parts: string[] = [];
            let combinedCol1Parts: string[] = [];

            dataRows.forEach(cells => {
                const c0 = (cells[0] || '').trim();
                const c1 = reconstructCellWithSubTables(cells.slice(1)).trim();
                if (c0) combinedCol0Parts.push(c0);
                if (c1) combinedCol1Parts.push(c1);
            });

            let col0Text = combinedCol0Parts.join('<br>');
            let col1Text = combinedCol1Parts.join('<br>');

            // Trích xuất toàn bộ tranh ảnh, hình vẽ học liệu từ Cột 1 (Tổ chức thực hiện) sang Cột 2 (Sản phẩm)
            const imgRegex = /(?:!\[[^\]]*\]\([^)]+\)|<img[^>]*>|\*{0,2}\[\s*(?:HINHANHGOC|HINH_ANH_GOC|HINH_ANH|HINHANH|HÌNH_ẢNH_GỐC|HÌNH_ẢNH|HÌNH_VẼ_GỐC|HÌNH_VẼ|HÌNH_MINH_HỌA|HÌNH|HINH|IMG|IMAGE|ẢNH_GỐC|ẢNH|ANH|SƠ_ĐỒ|SO_DO|TRANH_ẢNH|TRANH|Hình\s*ảnh\s*gốc|Hình\s*ảnh|Hình\s*vẽ\s*gốc|Hình\s*vẽ|Hình\s*minh\s*họa|Hình|Ảnh\s*gốc|Ảnh\s*minh\s*họa|Ảnh|Tranh\s*ảnh|Tranh\s*vẽ|Tranh|Sơ\s*đồ|Hinh\s*anh|Hinh\s*ve)[\s_:.\-0-9a-zA-ZÀ-ỹ*]*\]\*{0,2})/gi;
            const extractedImgsFromCol0: string[] = [];
            col0Text = col0Text.replace(imgRegex, (m) => {
                if (/MATH|CÔNG_THỨC|PHÂN_SỐ|\d+\/\d+|\$|\\frac/i.test(m)) return m;
                extractedImgsFromCol0.push(m.trim());
                return '';
            }).replace(/(?:<br\s*\/?>\s*)+/gi, '<br>').replace(/^(?:<br\s*\/?>|\s)+|(?:<br\s*\/?>|\s)+$/gi, '').trim();

            if (extractedImgsFromCol0.length > 0) {
                const imgBlock = extractedImgsFromCol0.join('<br>');
                col1Text = col1Text ? `${imgBlock}<br>${col1Text}` : imgBlock;
            }

            if (!col1Text) {
                col1Text = "- Bài làm, câu trả lời, sản phẩm học tập hoàn chỉnh.<br>- Lời giải, đáp án chi tiết các bài tập / hoạt động.";
            }

            col0Text = col0Text.replace(/^\\\*\s*/, "").replace(/^\\s+/, "");
            col1Text = col1Text.replace(/^\\\*\s*/, "").replace(/^\\s+/, "");

            const relocatedFinal = relocateAndSanitizeActivityCells(col0Text, col1Text);
            col0Text = relocatedFinal.col1Text;
            col1Text = relocatedFinal.col2Text;

            const contentRow = new TableRow({
                children: [
                    new TableCell({
                        children: parseDocxCellContent(col0Text, {}, false) as any,
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        borders: {
                            top: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            bottom: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            left: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            right: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                        },
                    }),
                    new TableCell({
                        children: parseDocxCellContent(col1Text, {}, false) as any,
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        borders: {
                            top: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            bottom: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            left: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            right: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                        },
                    }),
                ]
            });

            return new Table({
                rows: [headerRow, contentRow],
                width: { size: 100, type: WidthType.PERCENTAGE },
                layout: TableLayoutType.AUTOFIT,
            });
        }

        // Generic Table (not 2-column activity table)
        let maxCols = 0;
        parsedRows.forEach(cells => {
            if (cells.length > maxCols) maxCols = cells.length;
        });

        const rows = parsedRows.map((cells, rowIndex) => {
            while (cells.length < maxCols) {
                cells.push('');
            }
            if (cells.length === 0) {
                cells = [''];
            }

            const isHeaderRow = rowIndex === 0;

            return new TableRow({
                children: cells.map((cellContent) => {
                    let cellText = cellContent.trim();
                    cellText = cellText.replace(/^\\\*\s*/, "").replace(/^\\\s+/, "");
                    const baseStyles = isHeaderRow ? { bold: true } : {};

                    return new TableCell({
                        children: parseDocxCellContent(cellText, baseStyles, isHeaderRow) as any,
                        width: { size: Math.floor(100 / Math.max(1, maxCols)), type: WidthType.PERCENTAGE },
                        margins: { top: 80, bottom: 80, left: 120, right: 120 },
                        borders: {
                            top: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            bottom: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            left: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                            right: { style: BorderStyle.SINGLE, size: 1, color: "000000" },
                        },
                    });
                })
            });
        });

        return new Table({
            rows: rows,
            width: { size: 100, type: WidthType.PERCENTAGE },
            layout: TableLayoutType.AUTOFIT,
        });
    } catch (e) {
        console.error("Lỗi parse table:", e);
        return null;
    }
  };

  const generateDocx = async () => {
    if (!safeResult) return;
    setIsGeneratingDoc(true);

    try {
      // Pre-convert any SVG or WebP data in imageCache to PNG DataURLs for DOCX ImageRun compatibility
      for (const key of Object.keys(imageCache)) {
        const item = imageCache[key];
        if (!item || !item.dataUrl) continue;
        if (item.dataUrl.startsWith('data:image/svg+xml') || item.dataUrl.includes('<svg')) {
          try {
            const rawSvg = item.dataUrl.startsWith('data:image/svg+xml')
              ? decodeURIComponent(item.dataUrl.replace(/^data:image\/svg\+xml;[^,]*,/, ''))
              : item.dataUrl;
            const pngUrl = await convertSvgToPngDataUrl(rawSvg, 500, 320);
            item.dataUrl = pngUrl;
          } catch (e) {
            console.warn("Could not pre-convert SVG to PNG for docx:", e);
          }
        } else if (/^data:image\/(?:webp|bmp)\b/i.test(item.dataUrl) && typeof document !== 'undefined') {
          try {
            const pngUrl = await new Promise<string>((resolve) => {
              const img = new Image();
              img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.naturalWidth || 400;
                canvas.height = img.naturalHeight || 280;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                  ctx.drawImage(img, 0, 0);
                  resolve(canvas.toDataURL('image/png'));
                } else {
                  resolve(item.dataUrl);
                }
              };
              img.onerror = () => resolve(item.dataUrl);
              img.src = item.dataUrl;
            });
            item.dataUrl = pngUrl;
          } catch {
            // keep original
          }
        }
      }

      // Pre-process: Clean up stray MathType artifacts, normalize math formula spacing, and collapse multi-line HTML tables
      let preProcessedResult = safeResult
        .replace(/\$?\s*EMBED\s+Equation(?:\.DSMT4|\.3|\.2|\b[^\s<"]*)\s*\$?|\[CÔNG_THỨC_TOÁN:\s*MathType\]/gi, '')
        .replace(/\\\[([\s\S]*?)\\\]/g, (match, content) => `$$${content.trim()}$$`)
        .replace(/\\\(([\s\S]*?)\\\)/g, (match, content) => `$${content.trim()}$`)
        .replace(/\[MATH:\s*([\s\S]*?)\]/g, (match, content) => `$${content.trim()}$`);

      preProcessedResult = repairRacToFrac(preProcessedResult);
      preProcessedResult = ensureSpaceAroundMath(preProcessedResult);
      preProcessedResult = preProcessedResult.replace(/<table[\s\S]*?<\/table>/gi, match => match.replace(/\r?\n/g, ' '));

      // Tự động kiểm tra và bảo tồn TẤT CẢ hình vẽ, tranh, biểu đồ gốc còn thiếu vào CỘT 2 (Sản phẩm)
      const validEduImages = getUniqueValidEducationalImages();
      const missingEducationalImages = validEduImages
        .filter(({ num, tag }) => {
          if (preProcessedResult.includes(tag)) return false;
          if (num !== null) {
            const numTagRe = new RegExp(`\\[(?:HINHANHGOC|HINH_ANH_GOC|HINH_ANH|HINHANH|HÌNH_ẢNH_GỐC|HÌNH_ẢNH|HÌNH_VẼ_GỐC|HÌNH_VẼ|HÌNH|HINH|IMG|IMAGE|ẢNH_GỐC|ẢNH|BIỂU_ĐỒ|BIEU_DO|ĐỒ_THỊ|SƠ_ĐỒ|SO_DO|TRANH)[_\\s#:.-]*${num}\\b`, 'i');
            if (numTagRe.test(preProcessedResult)) return false;
          }
          return true;
        })
        .map(v => v.tag);

      if (missingEducationalImages.length > 0) {
        console.log("[DOCX Export] Tự động chèn hình vẽ/biểu đồ gốc còn thiếu:", missingEducationalImages);
        if (layoutFormat !== 'no_table') {
          const imgTagsInCell = missingEducationalImages.map(t => `<br>${t}<br>`).join(' ');

          let inserted = false;
          preProcessedResult = preProcessedResult.replace(/(\|\s*:---+\s*\|\s*:---+\s*\|\s*\r?\n\|[^|\n]+\|)([^|\n]*)(\|)/i, (match, prefix, col2Content, closingPipe) => {
            inserted = true;
            return `${prefix} ${imgTagsInCell} ${col2Content}${closingPipe}`;
          });

          if (!inserted) {
            preProcessedResult = preProcessedResult.replace(/(\|[ \t]*\*\*Bước\s*1:[^|\n]+\|[ \t]*)([^|\n]*)(\|)/i, (match, prefix, col2Content, closingPipe) => {
              inserted = true;
              return `${prefix} ${imgTagsInCell} ${col2Content}${closingPipe}`;
            });
          }
          if (!inserted) {
            preProcessedResult += `\n\n${missingEducationalImages.join('\n\n')}`;
          }
        } else {
          const updated = preProcessedResult.replace(/(\*\*c\)\s*Sản\s*phẩm:[^\n]*)/i, `$1\n${missingEducationalImages.join('\n')}`);
          preProcessedResult = updated !== preProcessedResult ? updated : `${preProcessedResult}\n\n${missingEducationalImages.join('\n\n')}`;
        }
      }

      // Đảm bảo toàn bộ tranh ảnh, hình vẽ trong toàn bộ tài liệu nằm ở Cột 2 (Sản phẩm) khi dùng bảng 2 cột
      if (layoutFormat !== 'no_table') {
        preProcessedResult = moveImagesFromToChucToSanPham(preProcessedResult);
      }
      const lines = preProcessedResult.split('\n');
      const children: (Paragraph | Table)[] = [];
      let tableBuffer: string[] = [];
      let inTable = false;

      // === CONSTANTS FOR FORMATTING ===
      const FIRST_LINE_INDENT = 720; // 1.27cm
      const PARAGRAPH_SPACING = { before: 120, after: 0, line: 240, lineRule: LineRuleType.AUTO };

      const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
      const noBorders = {
        top: noBorder,
        bottom: noBorder,
        left: noBorder,
        right: noBorder,
        insideHorizontal: noBorder,
        insideVertical: noBorder,
      };

      // Header Phụ lục IV & Thông tin Trường / Tổ / Giáo viên
      if (teacherInfo?.includeInHeader && (teacherInfo.schoolName || teacherInfo.teacherName || teacherInfo.department)) {
          // 1. Phụ lục IV ở góc trên bên phải
          children.push(new Paragraph({
              children: [
                  new TextRun({
                      text: "Phụ lục IV",
                      bold: true,
                      size: 28,
                      font: "Times New Roman"
                  })
              ],
              alignment: AlignmentType.RIGHT,
              spacing: { before: 0, after: 100, line: 240, lineRule: LineRuleType.AUTO }
          }));

          let schoolClean = teacherInfo.schoolName || "THCS Đồng Yên";
          if (schoolClean.startsWith("Trường: ")) schoolClean = schoolClean.replace(/^Trường:\s*/i, '');
          else if (schoolClean.startsWith("Trường ")) schoolClean = schoolClean.replace(/^Trường\s+/i, '');

          let deptClean = teacherInfo.department || "Khoa học Tự Nhiên";
          if (deptClean.startsWith("Tổ: ")) deptClean = deptClean.replace(/^Tổ:\s*/i, '');
          else if (deptClean.startsWith("Tổ ")) deptClean = deptClean.replace(/^Tổ\s+/i, '');

          const teacherClean = teacherInfo.teacherName || "Mai Văn Hùng";

          // 2. Bảng 2 cột không viền (Trường, Tổ bôi đỏ bên trái & Họ tên giáo viên bên phải)
          const headerTable = new Table({
              borders: noBorders,
              rows: [
                  new TableRow({
                      children: [
                          new TableCell({
                              width: { size: 55, type: WidthType.PERCENTAGE },
                              borders: noBorders,
                              children: [
                                  new Paragraph({
                                      children: [
                                          new TextRun({ text: "Trường: ", bold: true, size: 28, font: "Times New Roman" }),
                                          new TextRun({ text: schoolClean, bold: true, size: 28, font: "Times New Roman" })
                                      ],
                                      spacing: { before: 0, after: 60, line: 240, lineRule: LineRuleType.AUTO },
                                      alignment: AlignmentType.LEFT
                                  }),
                                  new Paragraph({
                                      children: [
                                          new TextRun({ text: "Tổ: ", bold: true, size: 28, font: "Times New Roman" }),
                                          new TextRun({ text: deptClean, bold: true, color: "FF0000", size: 28, font: "Times New Roman" })
                                      ],
                                      spacing: { before: 0, after: 120, line: 240, lineRule: LineRuleType.AUTO },
                                      alignment: AlignmentType.LEFT
                                  })
                              ]
                          }),
                          new TableCell({
                              width: { size: 45, type: WidthType.PERCENTAGE },
                              borders: noBorders,
                              children: [
                                  new Paragraph({
                                      children: [
                                          new TextRun({ text: "Họ và tên giáo viên:", size: 28, font: "Times New Roman" })
                                      ],
                                      spacing: { before: 0, after: 60, line: 240, lineRule: LineRuleType.AUTO },
                                      alignment: AlignmentType.CENTER
                                  }),
                                  new Paragraph({
                                      children: [
                                          new TextRun({ text: teacherClean, bold: true, size: 28, font: "Times New Roman" })
                                      ],
                                      spacing: { before: 0, after: 120, line: 240, lineRule: LineRuleType.AUTO },
                                      alignment: AlignmentType.CENTER
                                  })
                              ]
                          })
                      ]
                  })
              ],
              width: { size: 100, type: WidthType.PERCENTAGE },
              layout: TableLayoutType.AUTOFIT,
          });

           children.push(headerTable);
      }

      for (let i = 0; i < lines.length; i++) {
        const rawLine = lines[i].trimEnd();
        let trimmed = rawLine.trim();

        // --- CLEANING ARTIFACTS START ---
        // 1. Remove leftover HTML anchors if any
        trimmed = trimmed.replace(/<a\s+id="[^"]*"><\/a>/gi, "");
        
        // 2. Remove escaped asterisk at start (e.g. "\* Text")
        trimmed = trimmed.replace(/^\\\*\s*/, "");

        // 3. Remove escaped space at start (e.g. "\ Text")
        trimmed = trimmed.replace(/^\\\s+/, "");

        // 4. Remove any markdown hashes ##### or #### at the start of lines
        trimmed = trimmed.replace(/^#{3,6}\s*/, "");
        
        // Re-trim after cleaning
        trimmed = trimmed.trim();

        // Đối với giáo án 2 cột: Bỏ hoàn toàn 2 mục c) Sản phẩm và d) Tổ chức thực hiện (hoặc c) Tổ chức thực hiện)
        if (layoutFormat !== 'no_table' && /^(?:\*\*|\*|_)?(?:c|d)\s*[\)\.:\-]\s*(?:Sản\s*phẩm|Tổ\s*chức\s*thực\s*hiện|Tiến\s*trình)/i.test(trimmed)) {
            continue;
        }
        
        // 1. Table Handling
        if (trimmed.startsWith('|')) {
            inTable = true;
            tableBuffer.push(rawLine);
            continue;
        } else if (inTable) {
            if (tableBuffer.length > 0) {
                const tableNode = createTableFromMarkdown(tableBuffer);
                if (tableNode) {
                    children.push(tableNode);
                }
                tableBuffer = [];
            }
            inTable = false;
        }

        // 2. Empty Line Handling
        if (!trimmed) {
          continue;
        }

        // Horizontal Rule or empty stray bullet lines (-, +, •, *)
        if (trimmed === '---' || trimmed === '***' || trimmed === '___' || trimmed === '-' || trimmed === '+' || trimmed === '•' || trimmed === '*') {
          continue;
        }

        // Check for "* Hướng dẫn về nhà" (Ảnh 2)
        if (/^\*?\s*Hướng\s*dẫn\s*(?:về\s*nhà|học\s*ở\s*nhà|tự\s*học)/i.test(trimmed)) {
          children.push(new Paragraph({
            children: [
              new TextRun({
                text: "* Hướng dẫn về nhà",
                bold: true,
                size: 28,
                font: "Times New Roman"
              })
            ],
            spacing: { before: 200, after: 80, line: 240, lineRule: LineRuleType.AUTO },
            indent: { firstLine: FIRST_LINE_INDENT },
            alignment: AlignmentType.JUSTIFIED
          }));
          continue;
        }

        // Check for sub-items: "1. Ôn tập kiến thức:", "- Ôn tập kiến thức:", "- Bài tập về nhà:", "- Chuẩn bị bài mới:"
        const hwSubMatch = trimmed.match(/^((?:[\+\-\*•]\s*|\d+[\.\)]\s*))?(?:\*\*)?((?:Ôn\s*tập\s*kiến\s*thức|Bài\s*tập\s*về\s*nhà|Chuẩn\s*bị\s*bài\s*mới)\s*:?)(?:\*\*)?(?:[ \t]+(.*))?$/i);
        if (hwSubMatch) {
          const prefix = hwSubMatch[1] ? (/^\d/.test(hwSubMatch[1].trim()) ? `${hwSubMatch[1].trim()} ` : '- ') : '- ';
          const cleanLbl = hwSubMatch[2].replace(/\*/g, '').replace(/:+$/, '').trim();
          let rest = (hwSubMatch[3] || '').replace(/^[:\*\s]+/, '').trim();
          if (rest.endsWith('**') && !rest.slice(0, -2).includes('**')) {
            rest = rest.slice(0, -2).trim();
          }
          const formattedHw = rest ? `${prefix}**${cleanLbl}:** ${rest}` : `${prefix}**${cleanLbl}:**`;
          children.push(new Paragraph({
            children: parseTextWithFormatting(formattedHw),
            spacing: PARAGRAPH_SPACING,
            indent: { firstLine: FIRST_LINE_INDENT },
            alignment: AlignmentType.JUSTIFIED
          }));
          continue;
        }

        // 3. Center-aligned Lesson Title & metadata (Ảnh 1)
        if (trimmed.startsWith('# ') || (/^(?:Bài|BÀI)\s*\d+/i.test(trimmed) && trimmed.length < 150)) {
          children.push(new Paragraph({
            children: parseTextWithFormatting(trimmed.replace(/^#+\s*/, ''), { bold: true, size: 30 }),
            heading: HeadingLevel.TITLE,
            spacing: { before: 180, after: 60, line: 240, lineRule: LineRuleType.AUTO },
            alignment: AlignmentType.CENTER
          }));
        } 
        else if (/^(?:Môn\s*học|Thời\s*gian\s*thực\s*hiện|Số\s*báo\s*giảng)/i.test(trimmed) && trimmed.length < 220) {
          children.push(new Paragraph({
            children: parseTextWithFormatting(trimmed),
            spacing: { before: 40, after: 40, line: 240, lineRule: LineRuleType.AUTO },
            alignment: AlignmentType.CENTER
          }));
        }
        else if (trimmed.startsWith('<center>') && trimmed.endsWith('</center>')) {
          children.push(new Paragraph({
            children: parseTextWithFormatting(trimmed.replace('<center>', '').replace('</center>', '')),
            spacing: PARAGRAPH_SPACING,
            alignment: AlignmentType.CENTER
          }));
        }
        else if (trimmed.startsWith('## ')) {
          children.push(new Paragraph({
            children: parseTextWithFormatting(trimmed.replace('## ', '')),
            heading: HeadingLevel.HEADING_1,
            spacing: PARAGRAPH_SPACING,
            indent: { firstLine: FIRST_LINE_INDENT },
            alignment: AlignmentType.JUSTIFIED
          }));
        } 
        else if (trimmed.startsWith('### ')) {
          children.push(new Paragraph({
             children: parseTextWithFormatting(trimmed.replace('### ', '')),
            heading: HeadingLevel.HEADING_2,
            spacing: PARAGRAPH_SPACING,
            indent: { firstLine: FIRST_LINE_INDENT },
            alignment: AlignmentType.JUSTIFIED
          }));
        }
        else if (trimmed.startsWith('#### ')) {
            children.push(new Paragraph({
               children: parseTextWithFormatting(trimmed.replace('#### ', '')),
              heading: HeadingLevel.HEADING_3,
              spacing: PARAGRAPH_SPACING,
              indent: { firstLine: FIRST_LINE_INDENT },
              alignment: AlignmentType.JUSTIFIED
            }));
        }
        // 4. List Handling
        else if (trimmed.startsWith('- ') || trimmed.startsWith('+ ') || trimmed.startsWith('* ')) {
            const outListText = /^\*\s+\*\*Bước\s*[1-4]\b/i.test(trimmed)
              ? trimmed
              : `- ${trimmed.substring(2)}`;
            children.push(new Paragraph({
                children: parseTextWithFormatting(outListText),
                spacing: PARAGRAPH_SPACING,
                indent: { firstLine: FIRST_LINE_INDENT },
                alignment: AlignmentType.JUSTIFIED
            }));
        }
        // 5. Regular Text
        else {
            const tableRegex = /<table[^>]*>[\s\S]*?<\/table>/gi;
            if (trimmed.match(tableRegex)) {
                const parts = trimmed.split(tableRegex);
                const matches = trimmed.match(tableRegex);
                let matchIdx = 0;
                
                parts.forEach((part, index) => {
                    if (part.trim() || parts.length === 1) {
                         children.push(new Paragraph({
                            children: parseTextWithFormatting(part.trim() || " "),
                            spacing: PARAGRAPH_SPACING,
                            indent: { firstLine: FIRST_LINE_INDENT },
                            alignment: AlignmentType.JUSTIFIED
                        }));
                    }
                    if (matches && matchIdx < matches.length && index < parts.length - 1) {
                        const htmlTable = matches[matchIdx];
                        matchIdx++;
                        children.push(parseHtmlTableToDocx(htmlTable, {}));
                    }
                });
            } else {
                 children.push(new Paragraph({
                    children: parseTextWithFormatting(trimmed),
                    spacing: PARAGRAPH_SPACING,
                    indent: { firstLine: FIRST_LINE_INDENT },
                    alignment: AlignmentType.JUSTIFIED
                }));
            }
        }
      }

      // Flush remaining table
      if (tableBuffer.length > 0) {
         const tableNode = createTableFromMarkdown(tableBuffer);
         if (tableNode) children.push(tableNode);
      }

      // Bảng chữ ký phê duyệt ở cuối văn bản (Ảnh 3)
      if (teacherInfo?.includeInHeader) {
          const reviewerClean = teacherInfo.reviewerName || "Nguyễn Thị Huệ";
          const teacherClean = teacherInfo.teacherName || "Mai Văn Hùng";

          const signatureTable = new Table({
              borders: noBorders,
              rows: [
                  new TableRow({
                      children: [
                          new TableCell({
                              width: { size: 50, type: WidthType.PERCENTAGE },
                              borders: noBorders,
                              children: [
                                  new Paragraph({
                                      children: [
                                          new TextRun({ text: "Người kiểm tra", bold: true, size: 28, font: "Times New Roman" })
                                      ],
                                      alignment: AlignmentType.CENTER,
                                      spacing: { before: 200, after: 800, line: 240, lineRule: LineRuleType.AUTO }
                                  }),
                                  new Paragraph({
                                      children: [
                                          new TextRun({ text: reviewerClean, bold: true, size: 28, font: "Times New Roman" })
                                      ],
                                      alignment: AlignmentType.CENTER,
                                      spacing: { before: 0, after: 120, line: 240, lineRule: LineRuleType.AUTO }
                                  })
                              ]
                          }),
                          new TableCell({
                              width: { size: 50, type: WidthType.PERCENTAGE },
                              borders: noBorders,
                              children: [
                                  new Paragraph({
                                      children: [
                                          new TextRun({ text: "Người xây dựng kế hoạch", bold: true, size: 28, font: "Times New Roman" })
                                      ],
                                      alignment: AlignmentType.CENTER,
                                      spacing: { before: 200, after: 800, line: 240, lineRule: LineRuleType.AUTO }
                                  }),
                                  new Paragraph({
                                      children: [
                                          new TextRun({ text: teacherClean, bold: true, size: 28, font: "Times New Roman" })
                                      ],
                                      alignment: AlignmentType.CENTER,
                                      spacing: { before: 0, after: 120, line: 240, lineRule: LineRuleType.AUTO }
                                  })
                              ]
                          })
                      ]
                  })
              ],
              width: { size: 100, type: WidthType.PERCENTAGE },
              layout: TableLayoutType.AUTOFIT
          });

          children.push(new Paragraph({ spacing: { before: 240, after: 120 } }));
          children.push(signatureTable);
      }

      // === PAGE MARGINS ===
      const doc = new Document({
        styles: {
          default: {
            document: {
              run: {
                size: 28, // 14pt
                font: "Times New Roman",
                color: "000000"
              },
              paragraph: {
                spacing: { line: 240, before: 120, after: 0 },
              }
            },
            title: {
                run: { size: 32, bold: true, font: "Times New Roman", color: "000000" },
                paragraph: { spacing: { before: 240, after: 120 }, alignment: AlignmentType.CENTER }
            },
            heading1: {
                run: { size: 28, bold: true, font: "Times New Roman", color: "000000" },
                paragraph: { spacing: { before: 120, after: 0 }, indent: { firstLine: FIRST_LINE_INDENT } }
            },
            heading2: {
                run: { size: 28, bold: true, font: "Times New Roman", color: "000000" },
                paragraph: { spacing: { before: 120, after: 0 }, indent: { firstLine: FIRST_LINE_INDENT } }
            },
            heading3: {
                run: { size: 28, bold: true, font: "Times New Roman", color: "000000" },
                paragraph: { spacing: { before: 120, after: 0 }, indent: { firstLine: FIRST_LINE_INDENT } }
            }
          }
        },
        sections: [{
          properties: {
            page: {
              margin: {
                top: 1134,
                bottom: 1134,
                left: 1418, 
                right: 1134,
              },
            },
          },
          children: children,
        }],
      });

      const blob = await Packer.toBlob(doc);
      FileSaver.saveAs(blob, "Giao_an_tich_hop.docx");
    } catch (error) {
      console.error("Lỗi tạo doc:", error);
      alert("Lỗi khi tạo file DOC. Đang tải xuống file văn bản thay thế.");
      handleDownloadTxt();
    } finally {
      setIsGeneratingDoc(false);
    }
  };

  const handleDownloadTxt = () => {
    if (!safeResult) return;
    const blob = new Blob([safeResult], { type: 'text/plain' });
    FileSaver.saveAs(blob, 'Giao_an_NLS.txt');
  };

  const getPreviewHtml = (text: string) => {
    if (!text) return "";

    // 0. Remove any erroneous image tags created from math fractions like [1/2], [S = 1/2...], [Phân số 1/2]
    text = text.replace(/\[\s*(?:phân\s*số\s*)?\d+\/\d+\s*\]/gi, '');
    text = text.replace(/\[\s*(?:HÌNH|HINH|IMG|IMAGE|ẢNH|ANH)?[\s_]*\d+\/\d+[\s_]*\]/gi, '');

    // Regex matching legitimate image placeholders (e.g., [HINHANHGOC_1], [IMG1], [Hình 1: ...], [Biểu đồ 1: ...])
    const imgRegex = /(?:!\[([^\]]*)\]\(([^)]+)\)|\*{0,2}\[\s*(?:HINHANHGOC|HINH_ANH_GOC|HINH_ANH|HINHANH|HÌNH_ẢNH_GỐC|HÌNH_ẢNH|HÌNH_VẼ_GỐC|HÌNH_VẼ|HÌNH_MINH_HỌA|HÌNH|HINH|IMG|IMAGE|ẢNH_GỐC|ẢNH|ANH|SƠ_ĐỒ|SO_DO|BIỂU_ĐỒ|BIEU_DO|ĐỒ_THỊ|DO_THI|TRANH_ẢNH|TRANH|Hình\s*ảnh\s*gốc|Hình\s*ảnh|Hình\s*vẽ\s*gốc|Hình\s*vẽ|Hình\s*minh\s*họa|Ảnh\s*gốc|Ảnh\s*minh\s*họa|Biểu\s*đồ|Đồ\s*thị|Tranh\s*ảnh|Tranh\s*vẽ|Sơ\s*đồ|Hinh\s*anh|Hinh\s*ve)[\s_:.\-0-9a-zA-ZÀ-ỹ*]*\]\*{0,2})/gi;

    let html = text.replace(imgRegex, (match, p1, p2) => {
       const cleanMatch = match.replace(/^\*+|\*+$/g, '').trim();
       const numMatch = `${p1 || ''} ${p2 || ''} ${cleanMatch}`.match(/\d+/);
       const num = numMatch ? numMatch[0] : '1';
       
       const cachedImg = (p2 ? (lookupCachedImage(p2) || lookupCachedImage(p1 || '')) : null) || lookupCachedImage(cleanMatch) || lookupCachedImage(`HINHANHGOC_${num}`) || lookupCachedImage(num);

       if (cachedImg?.isMathFormula || cachedImg?.latex || /CONG_THUC|MATH/i.test(cleanMatch)) {
           return cachedImg?.latex ? ` ${cachedImg.latex} ` : '';
       }

       if (cachedImg && typeof cachedImg.dataUrl === 'string' && cachedImg.dataUrl.trim() !== '') {
           const iconAttr = cachedImg.isPictogramIcon ? ' data-pictogram="true"' : '';
           const defaultAlt = cachedImg.isPictogramIcon ? `Biểu tượng ${num}` : `Hình ${num}: Minh họa trực quan`;
           const cacheSrc = cachedImg.id && cachedImg.id !== 'inline' ? `cached://${cachedImg.id}` : cachedImg.dataUrl;
           return `<img src="${cacheSrc}" alt="${(p1 || defaultAlt).replace(/"/g, '&quot;')}" data-img-num="${num}"${iconAttr} />`;
       }

       return `<div class="my-2 p-2 bg-slate-50 border border-slate-200 rounded text-center text-xs text-slate-500 italic">[Hình vẽ gốc ${num}]</div>`;
    });

    // Remove any empty img tags that might cause React warning: <img src="" ...> or <img ... src="" ...>
    html = html.replace(/<img[^>]*?src=["']\s*["'][^>]*?>/gi, '');

    // Clean up any stray MathType EMBED Equation artifacts
    html = html.replace(/\$?\s*EMBED\s+Equation(?:\.DSMT4|\.3|\.2|\b[^\s<"]*)\s*\$?|\[CÔNG_THỨC_TOÁN:\s*MathType\]/gi, '');

    // Normalize LaTeX math formulas
    html = repairRacToFrac(html);
    html = html.replace(/\\\[([\s\S]*?)\\\]/g, (match, content) => `$$${content.trim()}$$`);
    html = html.replace(/\\\(([\s\S]*?)\\\)/g, (match, content) => `$${content.trim()}$`);
    html = html.replace(/\[MATH:\s*([\s\S]*?)\]/g, (match, content) => `$${content.trim()}$`);
    html = ensureSpaceAroundMath(html);

    html = html.replace(/^(\s*)\*\s+(\*\*Bước\s*[1-4])/gm, '$1&#42; $2');
    // Chỉ render KaTeX trước bên trong thẻ HTML <table>...</table>; phần Markdown giao cho remarkMath + rehypeKatex để tránh phình chuỗi 20x
    html = html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tbl) => {
      let outTbl = tbl.replace(/\$\$([\s\S]*?)\$\$/g, (match, expr) => {
        try {
          const rendered = katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false });
          return `<div class="katex-display-wrapper my-2 text-center overflow-x-auto">${rendered}</div>`;
        } catch {
          return match;
        }
      });
      outTbl = outTbl.replace(/\$([^\$\n\r]+?)\$/g, (match, expr) => {
        try {
          return katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false });
        } catch {
          return match;
        }
      });
      return outTbl;
    });

    return html;
  };

  const previewHtml = useMemo(() => {
    if (!safeResult || loading || !showPreview) return '';
    return getPreviewHtml(safeResult);
  }, [safeResult, loading, showPreview]);

  if (loading) {
    return (
      <div className="bg-white p-12 sm:p-16 rounded-2xl shadow-sm border border-slate-200 flex flex-col items-center justify-center min-h-[360px]">
        <div className="relative">
             <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-3 border-blue-900 border-t-transparent"></div>
             </div>
        </div>
        <h3 className="text-lg font-bold text-slate-800 mt-6">Đang phân tích và xử lý Kế hoạch bài dạy</h3>
        <p className="text-slate-500 text-xs sm:text-sm mt-1.5 text-center max-w-sm">
          Hệ thống đang tích hợp chuẩn hóa mục tiêu, tiến trình dạy học và bảo toàn cấu trúc tài liệu...
        </p>
        {safeResult && safeResult.length > 0 && (
          <p className="text-blue-700 text-xs font-medium mt-3">
            Đã tiếp nhận {safeResult.length.toLocaleString('vi-VN')} ký tự từ AI...
          </p>
        )}
      </div>
    );
  }

  if (!safeResult) return null;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 overflow-hidden animate-fade-in-up">
      {/* Banner Thành công hoặc Đang tải */}
      <div className="bg-slate-900 px-6 py-8 sm:py-10 flex flex-col items-center justify-center text-center space-y-3 text-white">
        <div className="w-12 h-12 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
           {loading ? <Sparkles size={26} className="animate-spin" /> : <CheckCircle size={26} />}
        </div>
        
        <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              {loading ? 'Đang tạo giáo án trực tiếp (Streaming)...' : 'Kế hoạch bài dạy đã được xử lý hoàn tất'}
            </h2>
            <p className="text-slate-300 mt-1 max-w-lg mx-auto text-xs sm:text-sm font-normal">
              {loading ? 'Nội dung đang được AI sinh trực tiếp theo thời gian thực bên dưới.' : 'Tài liệu đã được tích hợp đầy đủ năng lực mục tiêu và định dạng sẵn sàng cho Word (.docx).'}
            </p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3 mt-4 w-full max-w-md">
          <button 
            onClick={generateDocx}
            disabled={isGeneratingDoc}
            className="flex-1 flex items-center justify-center space-x-2 px-5 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-bold transition-colors shadow-sm active:scale-95 cursor-pointer"
          >
             {isGeneratingDoc ? (
                 <span className="animate-pulse">Đang xuất file Word...</span>
             ) : (
                 <>
                    <Download size={18} />
                    <span>Tải về file Word (.docx)</span>
                 </>
             )}
          </button>
          <button
             onClick={onReset}
             className="flex items-center justify-center space-x-1.5 px-4 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-sm font-semibold transition-colors border border-slate-700 active:scale-95 cursor-pointer"
          >
             <RotateCcw size={16} />
             <span>Soạn bài khác</span>
          </button>
        </div>

        {/* Chuyển nhanh chế độ cột đầu ra */}
        {onChangeLayoutFormat && !loading && (
          <div className="mt-1 inline-flex flex-wrap items-center justify-center gap-1.5 bg-slate-800/90 border border-slate-700 rounded-xl px-3 py-1.5 text-xs">
            <span className="text-slate-300 font-medium mr-1">Bố cục cột đầu ra:</span>
            <button
              type="button"
              onClick={() => onChangeLayoutFormat('table')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                layoutFormat !== 'no_table'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-700/70 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Kẻ bảng 2 cột
            </button>
            <button
              type="button"
              onClick={() => onChangeLayoutFormat('no_table')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                layoutFormat === 'no_table'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-700/70 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Không chia cột
            </button>
          </div>
        )}

        {/* Thông báo công thức toán OMML trực quan chuẩn Word */}
        <div className="mt-2 max-w-xl text-left bg-slate-800/80 border border-slate-700/60 rounded-xl p-3 text-xs text-slate-300 flex items-start gap-2.5">
          <span className="text-base leading-none mt-0.5">📐</span>
          <div>
            <span className="font-semibold text-amber-300">Công thức toán trực quan chuẩn Word (OMML): </span>
            Toàn bộ phân số, căn thức, lũy thừa, hệ phương trình, góc, ký hiệu toán học đã được dựng sẵn thành Equation chuẩn của Microsoft Word. Thầy/Cô tải file <span className="text-white font-medium">.docx</span> về mở là hiển thị trực quan ngay và có thể bấm trực tiếp vào công thức để chỉnh sửa.
          </div>
        </div>
      </div>

      {/* Accordion Toggle */}
      <div className="bg-white">
        <button 
            onClick={() => setShowPreview(!showPreview)}
            className="w-full flex items-center justify-center text-slate-700 text-xs font-bold uppercase tracking-wider py-3.5 hover:bg-slate-50 transition-colors border-b border-slate-100 cursor-pointer"
        >
            {showPreview ? (
                <>Thu gọn bản xem trước <ChevronUp size={16} className="ml-1.5" /></>
            ) : (
                <>Xem trước nội dung văn bản <ChevronDown size={16} className="ml-1.5" /></>
            )}
        </button>
      </div>

      {showPreview && (
        <div className="p-6 sm:p-10 border-t border-slate-200 bg-white font-serif max-w-none text-slate-800 text-sm sm:text-base leading-relaxed overflow-x-auto [&_p]:my-2 [&_p]:leading-relaxed [&_table]:w-full [&_table]:border-collapse [&_table]:border [&_table]:border-slate-400 [&_table]:my-4 [&_th]:border [&_th]:border-slate-400 [&_th]:p-2.5 [&_th]:bg-slate-100 [&_th]:font-bold [&_th]:text-center [&_td]:border [&_td]:border-slate-400 [&_td]:p-2.5 [&_td]:align-top [&_td]:leading-relaxed [&_h1]:text-xl [&_h1]:font-bold [&_h1]:my-4 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:my-3 [&_h3]:text-base [&_h3]:font-bold [&_h3]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-2 [&_li]:my-1 [&_li]:leading-relaxed [&_.katex-display]:my-3 [&_.katex-display]:overflow-x-auto [&_.katex]:text-slate-900 [&_span[style*='color: red']]:text-red-600 [&_span[style*='color: red']]:font-semibold [&_font[color='red']]:text-red-600 [&_font[color='red']]:font-semibold">
            {/* Top Header Mockup */}
            {teacherInfo?.includeInHeader && (
              <div className="mb-6 pb-2">
                <div className="text-right font-bold text-sm sm:text-base mb-2">Phụ lục IV</div>
                <div className="grid grid-cols-2 gap-4 text-sm sm:text-base">
                  <div>
                    <p className="font-bold text-slate-900">
                      Trường: {teacherInfo.schoolName ? teacherInfo.schoolName.replace(/^Trường:\s*/i, '').replace(/^Trường\s+/i, '') : 'THCS Đồng Yên'}
                    </p>
                    <p className="font-bold text-slate-900">
                      Tổ: <span className="text-red-600 font-bold">{teacherInfo.department ? teacherInfo.department.replace(/^Tổ:\s*/i, '').replace(/^Tổ\s+/i, '') : 'Khoa học Tự Nhiên'}</span>
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-slate-800">Họ và tên giáo viên:</p>
                    <p className="font-bold text-slate-900">{teacherInfo.teacherName || 'Mai Văn Hùng'}</p>
                  </div>
                </div>
              </div>
            )}

            <ReactMarkdown 
                remarkPlugins={[remarkMath, remarkGfm, remarkBreaks]} 
                rehypePlugins={[rehypeRaw, rehypeKatex]}
                urlTransform={(url) => {
                  if (url && (url.startsWith('cached://') || url.startsWith('data:image/') || url.startsWith('blob:'))) {
                    return url;
                  }
                  return defaultUrlTransform(url);
                }}
                components={{
                  img: ({ src, alt, ...imgProps }: any) => {
                    if (!src || typeof src !== 'string' || src.trim() === '') {
                      return null;
                    }
                    const normalizedSrc = src.startsWith('cached://') ? src.slice(9) : src;
                    let realSrc = normalizedSrc;
                    if (!realSrc.startsWith('data:image/') && !realSrc.startsWith('blob:') && !realSrc.startsWith('http://') && !realSrc.startsWith('https://')) {
                      const cached = lookupCachedImage(normalizedSrc) || lookupCachedImage(alt || '');
                      if (cached?.dataUrl) {
                        realSrc = cached.dataUrl;
                      } else {
                        realSrc = '';
                      }
                    }

                    if (!realSrc) {
                      return (
                        <div className="my-2 p-2 bg-slate-50 border border-slate-200 rounded text-center text-xs text-slate-500 italic">
                          [Hình vẽ gốc / Ảnh minh họa]
                        </div>
                      );
                    }

                    const numMatch = (alt || src).match(/\d+/);
                    const num = numMatch ? numMatch[0] : '1';
                    const cachedByNum = lookupCachedImage(`HINHANHGOC_${imgProps['data-img-num'] || num}`);
                    const isPictogram = imgProps['data-pictogram'] === 'true' || Boolean(cachedByNum?.isPictogramIcon) || (Boolean(alt) && /^Biểu tượng\s*\d+/i.test(alt));

                    if (isPictogram) {
                      return (
                        <img
                          src={realSrc}
                          alt={alt || `Biểu tượng ${num}`}
                          style={{ width: `${Math.min(Math.max(Math.round(cachedByNum?.width || 20), 16), 22)}px`, height: `${Math.min(Math.max(Math.round(cachedByNum?.height || 20), 16), 22)}px` }}
                          className="inline-block object-contain align-middle mx-0.5 my-0.5"
                        />
                      );
                    }

                    return (
                      <EducationalImageRenderer
                        src={realSrc}
                        alt={alt || `Hình vẽ / Sơ đồ minh họa ${num}`}
                        num={num}
                        id={normalizedSrc}
                      />
                    );
                  }
                }}
            >
            {previewHtml}
            </ReactMarkdown>

            {/* Bottom Signatures Mockup */}
            {teacherInfo?.includeInHeader && (
              <div className="mt-12 pt-4">
                <div className="grid grid-cols-2 gap-6 text-center text-sm sm:text-base">
                  <div>
                    <p className="font-bold text-slate-900">Người kiểm tra</p>
                    <div className="h-20 flex items-center justify-center text-xs text-slate-400 italic">
                      (Ký và ghi rõ họ tên)
                    </div>
                    <p className="font-bold text-slate-900">{teacherInfo.reviewerName || 'Nguyễn Thị Huệ'}</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">Người xây dựng kế hoạch</p>
                    <div className="h-20 flex items-center justify-center text-xs text-slate-400 italic">
                      (Ký và ghi rõ họ tên)
                    </div>
                    <p className="font-bold text-slate-900">{teacherInfo.teacherName || 'Mai Văn Hùng'}</p>
                  </div>
                </div>
              </div>
            )}
        </div>
      )}
    </div>
  );
};

export default ResultDisplay;