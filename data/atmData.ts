export interface AtmGroupDef {
  code: 'ATM1' | 'ATM2' | 'ATM3' | 'ATM4' | 'ATM5' | 'ATM6' | 'ATM7' | 'ATM8';
  name: string;
  nlsCodes: string[];
  coreFocus: string;
  cbDesc: string;
  tc1Desc: string;
  tc2Desc: string;
  nc1Desc: string;
}

export const ATM_GROUPS: AtmGroupDef[] = [
  {
    code: 'ATM1',
    name: 'Khai thác, đánh giá thông tin số và nhận diện rủi ro thông tin',
    nlsCodes: ['1.1', '1.2', '1.3'],
    coreFocus: 'Quy trình kiểm chứng SIFT (Stop – Investigate – Find – Trace), kiểm tra >=2 nguồn độc lập, tên miền/ngày đăng; nhận diện tin giả, tiêu đề giật gân, quảng cáo trá hình, link lừa đảo, QR phishing.',
    cbDesc: 'Phân biệt thông tin đúng/sai đơn giản; hỏi thầy cô, cha mẹ trước khi tin, nhấn link lạ hoặc chia sẻ thông tin trên mạng.',
    tc1Desc: 'Nêu ví dụ tin giả/tin lỗi thời/bóp méo ngữ cảnh; giải thích cơ chế lan truyền cảm xúc; thực hiện quy trình kiểm chứng độc lập >=2 nguồn (tên miền, nguồn thứ hai, ngày đăng, nhận xét độ tin cậy).',
    tc2Desc: 'Phân tích 4 dạng thông tin sai lệch và chiến lược thao túng cảm xúc (số liệu bị dùng sai, ảnh gây hiểu nhầm); độc lập kiểm chứng bài đăng mạng xã hội qua >=2 nguồn và viết phân tích/khuyến nghị.',
    nc1Desc: 'Đánh giá đa chiều nguồn tin học thuật/truyền thông số, phát hiện thiên kiến xác nhận, thao túng dư luận, deepfake/AI tổng hợp tin giả và đề xuất tiêu chí kiểm chứng nguồn tin.'
  },
  {
    code: 'ATM2',
    name: 'Giao tiếp, hợp tác, ứng xử và công dân số',
    nlsCodes: ['2.1', '2.2', '2.5', '2.6'],
    coreFocus: 'Ứng xử văn minh trên nhóm lớp/môi trường số; phân biệt mâu thuẫn thường vs bắt nạt mạng (cố ý, lặp lại, mất cân bằng quyền lực); nhận diện dụ dỗ trực tuyến (grooming); vai trò nhân chứng tích cực.',
    cbDesc: 'Giao tiếp lịch sự khi học trực tuyến; không nói chuyện/gặp gỡ người lạ quen qua mạng; báo ngay cho người lớn nếu gặp tin nhắn khó chịu.',
    tc1Desc: 'Chỉ ra >=3 dấu hiệu dụ dỗ trực tuyến (ca ngợi quá mức, giữ bí mật, hỏi ảnh/cơ thể); phân biệt mâu thuẫn thông thường vs bắt nạt mạng (3 tiêu chí); thực hiện lưu bằng chứng – chặn – báo cáo – báo người lớn.',
    tc2Desc: 'Phân loại mức độ bắt nạt mạng và hành vi vi phạm pháp luật; phân tích vòng lặp bắt nạt (kẻ bắt nạt – người chứng kiến im lặng – nạn nhân); thực hành hành động của nhân chứng tích cực không làm leo thang.',
    nc1Desc: 'Xây dựng chuẩn mực văn hóa tranh luận học thuật/xã hội trên không gian mạng, bảo vệ quyền công dân số, phân tích hệ quả pháp lý của phát ngôn thù hận và bạo lực mạng.'
  },
  {
    code: 'ATM3',
    name: 'Quản lí danh tính số, dữ liệu cá nhân và quyền riêng tư',
    nlsCodes: ['2.6', '4.2'],
    coreFocus: 'Bảo vệ dữ liệu nhạy cảm (CCCD, GPS, SĐT, ảnh riêng tư, mật khẩu, OTP, sức khỏe); dấu vết số tồn tại lâu dài; cài đặt quyền riêng tư >=2 nền tảng; xin phép trước khi đăng ảnh người khác.',
    cbDesc: 'Nhận biết thông tin cá nhân cần giữ bí mật (tên trường, địa chỉ, SĐT, ảnh gia đình) và không tự ý đăng tải hoặc gửi cho người lạ.',
    tc1Desc: 'Chỉ ra >=4 loại dữ liệu nhạy cảm (CCCD, GPS, ảnh riêng tư, OTP, sức khỏe); giải thích dấu vết số tồn tại lâu dài ảnh hưởng tương lai; tạo mật khẩu mạnh (>=8 ký tự) và cài đặt quyền riêng tư cơ bản.',
    tc2Desc: 'Rà soát 3 cài đặt quyền riêng tư quan trọng trên >=2 nền tảng; phân tích hậu quả lộ dữ liệu (mạo danh, lừa đảo) và đánh giá dữ liệu nền tảng vẫn thu thập dù đã bật riêng tư.',
    nc1Desc: 'Quản trị danh tính số và quyền riêng tư theo Luật Bảo vệ dữ liệu cá nhân 2025; đánh giá chính sách thu thập dữ liệu của nền tảng/ứng dụng và thực hành tối thiểu hóa dữ liệu cá nhân.'
  },
  {
    code: 'ATM4',
    name: 'An toàn thiết bị, tài khoản và ứng phó sự cố',
    nlsCodes: ['4.1', '4.2', '5.1', '5.2'],
    coreFocus: 'Mật khẩu mạnh + 2FA, không dùng chung/không chia sẻ mật khẩu kể cả bạn thân; nhận diện phishing (giả danh người thân, trúng thưởng, quà game); quy trình Sense–Think–Act & 3 Không; kịch bản ứng phó sự cố.',
    cbDesc: 'Không bấm vào đường link/quảng cáo lạ khi dùng máy tính, điện thoại; hỏi người lớn khi thiết bị hiện thông báo lạ hoặc bị khóa.',
    tc1Desc: 'Nhận diện >=3 hình thức lừa đảo lứa tuổi HS (giả người thân, link trúng thưởng, quà/tài khoản game giả); giải thích bẫy tâm lý cấp bách/hấp dẫn; áp dụng mật khẩu mạnh, 2FA và 3 Không.',
    tc2Desc: 'Phân tích thủ đoạn kỹ thuật/xã hội nâng cao (QR phishing, chiếm quyền tài khoản giả mạo nhắn vay tiền); lập sơ đồ kịch bản ứng phó >=2 tình huống tấn công tài khoản khác nhau.',
    nc1Desc: 'Áp dụng xác thực đa yếu tố (MFA), quản lý phiên đăng nhập/trình quản lý mật khẩu, đánh giá rủi ro bảo mật hệ thống/IoT và lập quy trình ứng cứu sự cố an toàn thông tin.'
  },
  {
    code: 'ATM5',
    name: 'Sức khỏe số, an sinh số và cân bằng đời sống số',
    nlsCodes: ['4.3', '4.4'],
    coreFocus: 'Nhận biết dấu hiệu lệ thuộc thiết bị/FOMO (thiếu ngủ, cáu kỉnh, mệt mỏi); giải thích cơ chế giữ chân người dùng (vòng lặp phần thưởng, cuộn vô tận); nhật ký Screen Time, kế hoạch cân bằng số & rác thải điện tử.',
    cbDesc: 'Ngồi đúng tư thế, bảo vệ mắt, nghỉ giải lao và tuân thủ thời gian sử dụng màn hình do cha mẹ/thầy cô quy định.',
    tc1Desc: 'Nêu >=3 dấu hiệu lệ thuộc thiết bị/MXH; giải thích cơ chế vòng lặp phần thưởng giữ chân người dùng; lập nhật ký thời gian màn hình và kế hoạch cân bằng số (ngừng màn hình 30 phút trước ngủ).',
    tc2Desc: 'Phân tích tác động của thuật toán cuộn vô tận, FOMO đến sức khỏe thể chất/tâm thần và kết quả học tập; thiết kế kế hoạch cải thiện thói quen số bằng số liệu thực chứng và xử lý rác thải điện tử.',
    nc1Desc: 'Đánh giá tác động của kinh tế chú ý (attention economy) đến sức khỏe tâm thần, tự quản trị an sinh số cá nhân bền vững và đề xuất giải pháp tiêu dùng công nghệ xanh.'
  },
  {
    code: 'ATM6',
    name: 'Sáng tạo nội dung số, bản quyền và trách nhiệm số',
    nlsCodes: ['3.1', '3.2', '3.3', '3.4'],
    coreFocus: 'Ghi nguồn đúng quy cách; phân biệt Creative Commons (CC) vs Bản quyền bảo lưu; khai báo minh bạch khi dùng công cụ số/AI; không tạo/đăng ảnh chế giễu, không xin phép hoặc nội dung vi phạm Luật An ninh mạng.',
    cbDesc: 'Không tự ý lấy ảnh/bài của bạn hoặc người khác làm bài của mình; hỏi phép và ghi tên tác giả khi dùng hình ảnh minh họa.',
    tc1Desc: 'Chỉ ra >=2 hành vi vi phạm bản quyền; phân biệt Creative Commons (CC) với bản quyền bảo lưu; tạo sản phẩm số (slide/infographic/video) dùng tư liệu có phép và ghi rõ nguồn.',
    tc2Desc: 'Nhận biết nội dung bị cấm theo Luật An ninh mạng 2025 (kích động thù hận, xúc phạm danh dự, giả mạo); tạo sản phẩm số ghi đúng loại giấy phép từng tư liệu và nêu >=2 hậu quả pháp lý nếu vi phạm.',
    nc1Desc: 'Thực thi đầy đủ giấy phép sở hữu trí tuệ/Creative Commons, liêm chính học thuật và trách nhiệm pháp lý – đạo đức khi xuất bản nội dung số đa phương tiện.'
  },
  {
    code: 'ATM7',
    name: 'Sử dụng AI an toàn khi học tập và sinh hoạt',
    nlsCodes: ['6.1', '6.2', '6.3'],
    coreFocus: 'Không nhập dữ liệu cá nhân nhạy cảm vào AI công cộng; kiểm chứng đầu ra AI bằng >=2 nguồn đáng tin cậy (chống ảo giác AI, không trích "nguồn ChatGPT"); phân biệt AI hỗ trợ học vs gian lận; nhận biết deepfake.',
    cbDesc: 'Biết AI chỉ là công cụ gợi ý có thể trả lời sai; không nhập họ tên, địa chỉ, số điện thoại cá nhân vào AI và chỉ dùng khi có người lớn/thầy cô hướng dẫn.',
    tc1Desc: 'Nêu >=2 loại dữ liệu không được nhập vào AI (họ tên, SĐT, địa chỉ, ảnh, mật khẩu); phân biệt dùng AI hỗ trợ học (gợi ý, giải thích) vs gian lận (chép nguyên văn); dùng AI an toàn và chỉ ra >=1 điểm cần kiểm chứng.',
    tc2Desc: 'Nhận biết >=2 dấu hiệu ảnh/video/tin tức deepfake; phân biệt AI hỗ trợ vs gian lận theo tiêu chí minh bạch; so sánh đầu ra của >=2 công cụ AI, phát hiện sai lệch/thiên kiến và lý giải nguyên nhân.',
    nc1Desc: 'Đánh giá phê phán thiên kiến thuật toán, ảo giác AI, rủi ro rò rỉ dữ liệu doanh nghiệp/cá nhân và tuân thủ minh bạch học thuật khi sử dụng AI tạo sinh.'
  },
  {
    code: 'ATM8',
    name: 'Tìm kiếm hỗ trợ, phục hồi và đóng góp cộng đồng số',
    nlsCodes: ['5.4', '4.3', '2.2'],
    coreFocus: 'Thứ tự ứng phó sự cố: lưu bằng chứng (ảnh chụp kèm URL, ngày giờ) -> chặn -> báo cáo nền tảng -> báo người lớn tin cậy (cha mẹ, GVCN, Tư vấn học đường, Tổng đài 111, 1800 599 920); hỗ trợ bạn không gây tổn thương thêm.',
    cbDesc: 'Biết tìm ngay cha mẹ, thầy cô hoặc gọi Tổng đài 111 khi gặp chuyện đáng sợ, bị bắt nạt hoặc bị dọa nạt trên mạng; không giấu giếm một mình.',
    tc1Desc: 'Xác định 4 kênh hỗ trợ (báo cáo nền tảng, tư vấn học đường, Tổng đài 111, GVCN); giải thích vì sao phải lưu bằng chứng trước khi chặn/xóa; lập kịch bản hỗ trợ bạn theo vai trò nhân chứng tích cực (lắng nghe riêng tư, không share/bình luận làm hại thêm).',
    tc2Desc: 'Thực hiện quy trình lưu bằng chứng chuẩn pháp lý (URL, thời gian, không chỉnh sửa); xây dựng kịch bản hỗ trợ bạn khi lộ ảnh riêng tư hoặc bị quấy rối theo đúng thứ tự xử lý và đầu mối chức năng.',
    nc1Desc: 'Điều phối kênh hỗ trợ chuyên sâu (Tổng đài 111, VNCERT/A05, công an địa phương), phục hồi tâm lý – danh tính số cho bản thân/bạn bè và tham gia chiến dịch xây dựng cộng đồng số an toàn.'
  }
];

export const ATM_SUBJECT_GUIDANCE: Record<string, { recommended: string[]; hooks: string }> = {
  'Tin học': {
    recommended: ['ATM1', 'ATM2', 'ATM3', 'ATM4', 'ATM5', 'ATM6', 'ATM7', 'ATM8'],
    hooks: 'Môn chủ công: tích hợp trực tiếp theo đúng Phụ lục 1/Phụ lục 3 (WWW/Tìm kiếm -> ATM1; Email/An toàn Internet/Phòng tác hại -> ATM4; Đạo đức & văn hóa số -> ATM2, ATM3, ATM5, ATM6; Đánh giá tin/AI -> ATM1, ATM7, ATM8).'
  },
  'Tin học và Công nghệ': {
    recommended: ['ATM1', 'ATM3', 'ATM4', 'ATM5'],
    hooks: 'Tìm kiếm thông tin số an toàn (ATM1), giữ bí mật thông tin cá nhân/mật khẩu (ATM3, ATM4), tư thế/thời gian dùng máy tính hợp lý bảo vệ mắt (ATM5).'
  },
  'Trí tuệ nhân tạo AI': {
    recommended: ['ATM7', 'ATM1', 'ATM3', 'ATM6'],
    hooks: 'Trọng tâm ATM7 (bảo mật dữ liệu không đưa thông tin nhạy cảm vào AI, kiểm chứng ảo giác AI bằng >=2 nguồn, phát hiện deepfake/thiên kiến), kết hợp ATM1, ATM3, ATM6 (minh bạch học thuật).'
  },
  'Toán': {
    recommended: ['ATM1', 'ATM5', 'ATM7'],
    hooks: 'Thống kê/Biểu đồ/Xác suất/Tỉ lệ: kiểm chứng độ tin cậy số liệu, biểu đồ gây hiểu nhầm trên mạng (ATM1); thống kê thời gian sử dụng thiết bị/cân bằng số bằng bảng tính (ATM5); dùng AI gợi ý cách giải nhưng bắt buộc tự kiểm chứng logic/kết quả (ATM7). Tránh gượng ép vào bài tính thuần túy.'
  },
  'Ngữ văn': {
    recommended: ['ATM1', 'ATM2', 'ATM6', 'ATM7'],
    hooks: 'Văn bản thông tin: kiểm chứng nguồn tin theo SIFT, phân biệt tin thật/giả/giật gân (ATM1); Văn bản nghị luận/Nói và nghe: giao tiếp văn minh trên nhóm chat lớp, nhân chứng tích cực chống bắt nạt mạng, cân bằng đời sống thực–ảo (ATM2, ATM5); Viết/Thuyết trình đa phương tiện: ghi nguồn, bản quyền CC, minh bạch AI (ATM6, ATM7).'
  },
  'Tiếng Việt': {
    recommended: ['ATM1', 'ATM2', 'ATM6'],
    hooks: 'Giao tiếp lịch sự, dùng từ ngữ thân thiện trong trao đổi học tập trực tuyến (ATM2); nhận biết tin sai/đọc hiểu nguồn thông tin (ATM1); ghi nguồn khi sưu tầm tranh/câu chuyện (ATM6).'
  },
  'Ngoại ngữ 1': {
    recommended: ['ATM2', 'ATM7', 'ATM1', 'ATM6'],
    hooks: 'Netiquette – giao tiếp lịch sự liên văn hóa trên môi trường số (ATM2); sử dụng AI/từ điển hỗ trợ dịch hoặc luyện nói mà không nhập thông tin cá nhân và luôn kiểm chứng lỗi sai ngữ cảnh (ATM7); đọc hiểu & kiểm chứng nguồn bài viết tiếng nước ngoài (ATM1, ATM6).'
  },
  'Ngoại ngữ 2': {
    recommended: ['ATM2', 'ATM7', 'ATM1'],
    hooks: 'Tương tác lịch sự trên không gian số đa văn hóa (ATM2); kiểm chứng kết quả công cụ dịch thuật/AI (ATM7); tra cứu nguồn học liệu tin cậy (ATM1).'
  },
  'Tiếng dân tộc thiểu số': {
    recommended: ['ATM2', 'ATM6'],
    hooks: 'Ứng xử tôn trọng bản sắc văn hóa dân tộc trên mạng xã hội (ATM2); ghi nguồn khi khai thác tư liệu văn hóa dân gian số (ATM6).'
  },
  'Khoa học tự nhiên': {
    recommended: ['ATM1', 'ATM4', 'ATM5', 'ATM6', 'ATM7'],
    hooks: 'Kiểm chứng thông tin khoa học, mẹo sức khỏe/dinh dưỡng/thực phẩm trên mạng bằng SIFT (ATM1); bảo vệ thị giác, giấc ngủ, thiết bị điện tử/rác thải pin & linh kiện (ATM4, ATM5); nộp báo cáo thực hành/video qua nền tảng nhà trường an toàn không lập tài khoản MXH trái độ tuổi, ghi nguồn ảnh/thí nghiệm (ATM3, ATM6).'
  },
  'Khoa học': {
    recommended: ['ATM1', 'ATM5'],
    hooks: 'Kiểm chứng thông tin khoa học/sức khỏe đơn giản từ nguồn chính thống (ATM1); bảo vệ sức khỏe mắt, giấc ngủ và phân loại rác thải pin/điện tử (ATM5).'
  },
  'Tự nhiên và Xã hội': {
    recommended: ['ATM2', 'ATM3', 'ATM5'],
    hooks: 'Bảo vệ bản thân trước người lạ trên mạng, giữ bí mật thông tin gia đình/trường học (ATM2, ATM3); cân bằng thời gian vui chơi ngoài trời và màn hình (ATM5).'
  },
  'Vật lý': {
    recommended: ['ATM1', 'ATM4', 'ATM5', 'ATM7'],
    hooks: 'An toàn thiết bị điện/điện tử (ATM4); kiểm chứng thông tin khoa học vật lí trên Internet và đánh giá mô phỏng AI (ATM1, ATM7); tác hại bức xạ ánh sáng màn hình đến thị lực (ATM5).'
  },
  'Hóa học': {
    recommended: ['ATM1', 'ATM5', 'ATM6'],
    hooks: 'Kiểm chứng tin đồn hóa chất/mỹ phẩm/thực phẩm qua nguồn khoa học uy tín (ATM1); tác động của rác thải pin và thiết bị điện tử tới môi trường (ATM5); trích nguồn dữ liệu hóa học khi làm báo cáo số (ATM6).'
  },
  'Sinh học': {
    recommended: ['ATM1', 'ATM5', 'ATM3'],
    hooks: 'Kiểm chứng thông tin y tế/sức khỏe sinh sản/dinh dưỡng bằng >=2 nguồn chính thống (ATM1); bảo vệ dữ liệu sức khỏe cá nhân (ATM3); tác động của lạm dụng màn hình/MXH lên giấc ngủ, hệ thần kinh, mắt (ATM5).'
  },
  'Lịch sử và Địa lý': {
    recommended: ['ATM1', 'ATM6', 'ATM3'],
    hooks: 'Kiểm chứng độ xác thực của tư liệu lịch sử, bản đồ, số liệu dân số/khí hậu trên Internet theo quy trình SIFT (ATM1); ghi nguồn và tôn trọng bản quyền bản đồ, tranh ảnh di sản số (ATM6); bảo vệ chủ quyền số & thông tin vị trí GPS (ATM3).'
  },
  'Lịch sử': {
    recommended: ['ATM1', 'ATM6'],
    hooks: 'Phân biệt sử liệu chính thống và thông tin xuyên tạc lịch sử trên mạng (ATM1); trích dẫn nguồn sử liệu số minh bạch (ATM6).'
  },
  'Địa lý': {
    recommended: ['ATM1', 'ATM3', 'ATM6'],
    hooks: 'Kiểm chứng số liệu kinh tế – xã hội và bản đồ số từ nguồn chính thống (ATM1, ATM6); bảo vệ dữ liệu định vị GPS cá nhân (ATM3).'
  },
  'Giáo dục công dân': {
    recommended: ['ATM2', 'ATM3', 'ATM6', 'ATM8'],
    hooks: 'Quyền trẻ em, quyền riêng tư và hình ảnh cá nhân trên không gian mạng (BLDS, Luật An ninh mạng, Luật Bảo vệ DLCN); phòng chống bắt nạt mạng, dụ dỗ trực tuyến, hậu quả pháp lý và kỹ năng tìm hỗ trợ qua Tổng đài 111 / lưu bằng chứng trước khi chặn (ATM2, ATM3, ATM6, ATM8).'
  },
  'Đạo đức': {
    recommended: ['ATM2', 'ATM3', 'ATM8'],
    hooks: 'Lịch sự, trung thực, tôn trọng bạn bè khi giao tiếp trực tuyến; giữ bí mật thông tin cá nhân và báo người lớn/Tổng đài 111 khi gặp hành vi xấu.'
  },
  'Giáo dục lối sống': {
    recommended: ['ATM2', 'ATM5', 'ATM8'],
    hooks: 'Hình thành thói quen dùng thiết bị số điều độ (ATM5), ứng xử văn minh trên mạng (ATM2) và biết tìm kiếm sự giúp đỡ tin cậy (ATM8).'
  },
  'Giáo dục kinh tế và pháp luật': {
    recommended: ['ATM1', 'ATM3', 'ATM4', 'ATM6', 'ATM8'],
    hooks: 'An toàn tài chính số, nhận diện lừa đảo trực tuyến (ATM4); bảo vệ dữ liệu cá nhân theo Luật BVDLCN 2025 (ATM3); bản quyền sở hữu trí tuệ & trách nhiệm pháp lý trên không gian mạng (ATM6, ATM8).'
  },
  'Công nghệ': {
    recommended: ['ATM4', 'ATM5', 'ATM6', 'ATM1'],
    hooks: 'An toàn sử dụng và bảo dưỡng thiết bị công nghệ, phòng tránh rò rỉ/hỏng hóc và tái chế rác thải điện tử theo vòng đời sản phẩm (ATM4, ATM5); bản quyền thiết kế kỹ thuật số (ATM6); tra cứu tài liệu kỹ thuật tin cậy (ATM1).'
  },
  'Giáo dục thể chất': {
    recommended: ['ATM5', 'ATM1', 'ATM8'],
    hooks: 'Tác động của lối sống tĩnh tại/lệ thuộc màn hình lên cột sống, thị lực, giấc ngủ và cân bằng giữa tập luyện thể chất với thiết bị số (ATM5); kiểm chứng trào lưu thử thách/bài tập nguy hiểm trên mạng xã hội (ATM1, ATM8).'
  },
  'Nghệ thuật': {
    recommended: ['ATM6', 'ATM7', 'ATM2'],
    hooks: 'Tôn trọng bản quyền âm nhạc/hình ảnh, sử dụng nguồn Creative Commons và ghi nguồn (ATM6); không tạo/lan truyền ảnh chế giễu bạn bè hoặc deepfake sai mục đích (ATM2, ATM7).'
  },
  'Hoạt động trải nghiệm/hướng nghiệp': {
    recommended: ['ATM2', 'ATM3', 'ATM5', 'ATM7', 'ATM8'],
    hooks: 'Nhật ký thời gian màn hình và thử thách 7 ngày cân bằng số (ATM5); xây dựng bộ quy tắc văn hóa nhóm chat lớp & nhân chứng tích cực (ATM2, ATM8); quản lí hình ảnh cá nhân khi hướng nghiệp/chia sẻ trên mạng (ATM3); dùng AI định hướng nghề nghiệp an toàn không lộ thông tin cá nhân (ATM7).'
  },
  'Giáo dục quốc phòng và an ninh': {
    recommended: ['ATM1', 'ATM4', 'ATM6', 'ATM8'],
    hooks: 'Nhận diện tin giả/thông tin xấu độc xuyên tạc trên không gian mạng (ATM1); bảo mật tài khoản, phòng chống tấn công mạng và báo cáo cơ quan chức năng (ATM4, ATM8); tuân thủ Luật An ninh mạng (ATM6).'
  },
  'Khác': {
    recommended: ['ATM1', 'ATM2', 'ATM5', 'ATM7'],
    hooks: 'Lựa chọn 1 (tối đa 2) nhóm ATM có kết nối tự nhiên nhất với mục tiêu bài học (kiểm chứng nguồn tin ATM1, ứng xử an toàn ATM2, cân bằng số ATM5, dùng AI có trách nhiệm ATM7).'
  }
};

export interface Appendix3MatchResult {
  matchedRow: string | null;
  nlsCodes: string[];
  atmCodes: string[];
  atmLines: string[];
  hasAnyAtmInDocument: boolean;
  confidence: 'high' | 'medium' | 'none';
}

const normalizeViText = (input: string): string => {
  return (input || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\s.]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const extractLessonNumberToken = (text: string): string | null => {
  const m = text.match(/(?:bài|chủ\s*đề|tiết)\s*(\d+(?:\.\d+)?)/i);
  return m ? `${m[1]}` : null;
};

const extractCleanTitleKeywords = (text: string): string[] => {
  const cleaned = normalizeViText(text)
    .replace(/^(?:tên\s*bài\s*(?:học|dạy)?|bài|chủ\s*đề|tiết)\s*\d*[:.\s-]*/i, '')
    .trim();
  const stopWords = new Set(['cua', 'và', 'va', 'các', 'cac', 'về', 've', 'trong', 'cho', 'với', 'voi', 'học', 'hoc', 'một', 'mot', 'số', 'so', 'bài', 'bai', 'tiết', 'tiet']);
  return cleaned
    .split(/\s+/)
    .filter(w => w.length >= 2 && !stopWords.has(w));
};

export const extractAppendix3Match = (
  distributionText: string | undefined,
  lessonTitle: string | undefined,
  lessonContent: string | undefined
): Appendix3MatchResult => {
  const rawDist = (distributionText || '').trim();
  if (!rawDist) {
    return {
      matchedRow: null,
      nlsCodes: [],
      atmCodes: [],
      atmLines: [],
      hasAnyAtmInDocument: false,
      confidence: 'none'
    };
  }

  const hasAnyAtmInDocument = /\bATM\s*[1-8]\b/i.test(rawDist);

  // Extract candidate query from lessonTitle or top non-empty lines of lessonContent
  const contentPreviewLines = (lessonContent || '')
    .replace(/<[^>]+>/g, ' ')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length > 2)
    .slice(0, 12);

  const explicitTitleLine = contentPreviewLines.find(l =>
    /^(?:tên\s*bài|bài\s*\d+|#+\s*bài|chủ\s*đề\s*\d+)/i.test(l.replace(/[*#]/g, '').trim())
  );
  const querySource = [lessonTitle, explicitTitleLine, ...contentPreviewLines.slice(0, 5)]
    .filter(Boolean)
    .join(' ');

  const targetNum = extractLessonNumberToken(querySource);
  const targetKeywords = extractCleanTitleKeywords(lessonTitle || explicitTitleLine || querySource).slice(0, 12);

  // Parse rows from distribution text
  const rows = rawDist
    .split(/\r?\n/)
    .map(r => r.trim())
    .filter(r => r.length > 6 && !/^---/.test(r));

  let bestRow: string | null = null;
  let bestScore = 0;

  for (const row of rows) {
    const normRow = normalizeViText(row);
    // Focus mainly on lesson column (usually first 2-3 pipe cells if pipe-separated)
    const pipeCells = row.split('|').map(c => c.trim());
    const headerPartNorm = normalizeViText(pipeCells.slice(0, 3).join(' '));
    const fullPartNorm = normRow;

    let score = 0;

    // 1. Lesson number match (strong signal)
    if (targetNum) {
      const baiRegex = new RegExp(`(?:^|\\s|\\|)\\s*bài\\s*${targetNum.replace('.', '\\.')}(?:\\b|[:\\s])`, 'i');
      if (baiRegex.test(pipeCells.slice(0, 3).join(' '))) {
        score += 18;
      } else if (baiRegex.test(row)) {
        score += 10;
      }
    }

    // 2. Title keyword overlap in primary cells
    let kwHitsHeader = 0;
    let kwHitsBody = 0;
    for (const kw of targetKeywords) {
      if (headerPartNorm.includes(kw)) kwHitsHeader++;
      else if (fullPartNorm.includes(kw)) kwHitsBody++;
    }
    score += kwHitsHeader * 6 + kwHitsBody * 2;

    // Bonus if the row actually contains NLS/ATM mappings (avoid selecting section headers like "Chủ đề 3 (07 tiết)")
    if (/\b\d\.\d\.(?:CB[12]|TC[12]|NC1)[a-d]?\b|\bATM\s*[1-8]\b/i.test(row)) {
      score += 3;
    }

    if (score > bestScore) {
      bestScore = score;
      bestRow = row;
    }
  }

  if (!bestRow || bestScore < 10) {
    return {
      matchedRow: null,
      nlsCodes: [],
      atmCodes: [],
      atmLines: [],
      hasAnyAtmInDocument,
      confidence: 'none'
    };
  }

  const nlsMatches = bestRow.match(/\b\d\.\d\.(?:CB[12]|TC[12]|NC1)[a-d]?\b/gi) || [];
  const nlsCodes = Array.from(new Set(nlsMatches));

  const atmPairMatches = bestRow.match(/ATM\s*[1-8](?:\s*[–—-]\s*\d\.\d\.(?:CB[12]|TC[12]|NC1)[a-d]?)?[^|/\n]*/gi) || [];
  const atmLines = Array.from(new Set(atmPairMatches.map(s => s.replace(/\s+/g, ' ').trim())));

  const atmCodeMatches = bestRow.match(/\bATM\s*[1-8]\b/gi) || [];
  const atmCodes = Array.from(new Set(atmCodeMatches.map(c => c.replace(/\s+/g, '').toUpperCase())));

  return {
    matchedRow: bestRow,
    nlsCodes,
    atmCodes,
    atmLines,
    hasAnyAtmInDocument,
    confidence: bestScore >= 20 ? 'high' : 'medium'
  };
};

export const getGradeBandForAtm = (grade: number): { band: 'CB1' | 'CB2' | 'TC1' | 'TC2' | 'NC1'; levelLabel: string } => {
  const g = Number(grade) || 6;
  if (g <= 3) return { band: 'CB1', levelLabel: `Lớp ${g} (Bậc 1 – CB1)` };
  if (g <= 5) return { band: 'CB2', levelLabel: `Lớp ${g} (Bậc 2 – CB2)` };
  if (g <= 7) return { band: 'TC1', levelLabel: `Lớp ${g} (Bậc 3 – TC1)` };
  if (g <= 9) return { band: 'TC2', levelLabel: `Lớp ${g} (Bậc 4 – TC2)` };
  return { band: 'NC1', levelLabel: `Lớp ${g} (Bậc 5 – NC1)` };
};

export const buildAtmFrameworkContext = (
  subject: string,
  grade: number,
  options: {
    selectedAtmGroups?: string[];
    atmSyncMode?: 'sync_pl3' | 'always';
    appendixMatch?: Appendix3MatchResult;
    useRedHtmlSpan?: boolean;
  }
): string => {
  const { band, levelLabel } = getGradeBandForAtm(grade);
  const subjGuide = ATM_SUBJECT_GUIDANCE[subject] || ATM_SUBJECT_GUIDANCE['Khác'];
  const manualSelected = (options.selectedAtmGroups || []).filter(Boolean);
  const appMatch = options.appendixMatch;
  const redWrap = options.useRedHtmlSpan
    ? `<span style="color: red;">*...*</span>`
    : `*... (bắt đầu dòng bằng dấu *, KHÔNG gạch đầu dòng)*`;

  // Xác định chế độ khớp Phụ lục 3
  let appendixInstruction = '';
  if (appMatch && appMatch.matchedRow) {
    if (appMatch.atmLines.length > 0) {
      appendixInstruction = `
      ✅ ĐÃ KHỚP CHÍNH XÁC BÀI HỌC TRONG PHỤ LỤC 3 (CÓ TÍCH HỢP ATM):
      - Hàng khớp trong Phụ lục 3: ${appMatch.matchedRow}
      - Các mã NLS trong Phụ lục 3: ${appMatch.nlsCodes.join(', ') || '(theo hàng khớp)'}
      - CÁC MÃ VÀ YÊU CẦU ATM BẮT BUỘC TRONG PHỤ LỤC 3:
        ${appMatch.atmLines.map(l => `• ${l}`).join('\n        ')}
      🚨 QUY TẮC TUÂN THỦ TUYỆT ĐỐI: PHẢI GIỮ NGUYÊN CHÍNH XÁC MÃ ATM VÀ CẶP MÃ TT02 (${appMatch.atmCodes.join(', ')}) CÙNG NỘI DUNG YCCĐ ATM Ở TRÊN ĐƯA VÀO PHẦN I (MỤC TIÊU NĂNG LỰC SỐ) VÀ PHẦN III (TIẾN TRÌNH DẠY HỌC). CẤM TỰ Ý ĐỔI SANG NHÓM ATM KHÁC HOẶC SAI CẤP ĐỘ (${band}).`;
    } else if (appMatch.hasAnyAtmInDocument && options.atmSyncMode !== 'always' && manualSelected.length === 0) {
      appendixInstruction = `
      ⚠️ KHỚP PHỤ LỤC 3: File Phụ lục 3 đã tải lên ĐÃ CÓ PHÂN CÔNG ATM Ở CÁC BÀI KHÁC, NHƯNG BÀI HỌC NÀY KHÔNG ĐƯỢC GÁN MÃ ATM TRONG PHỤ LỤC 3:
      - Hàng khớp trong Phụ lục 3: ${appMatch.matchedRow}
      - Các mã NLS trong Phụ lục 3: ${appMatch.nlsCodes.join(', ') || '(theo hàng khớp)'}
      🚨 QUY TẮC KHỚP PHỤ LỤC 3: Để KHỚP 100% PHỤ LỤC 3, bài này CHỈ TÍCH HỢP ĐÚNG CÁC CHỈ BÁO NĂNG LỰC SỐ ĐÃ GHI TRONG HÀNG KHỚP PHỤ LỤC 3 TRÊN, KHÔNG GÁN THÊM MÃ ATM MỚI TRÁI VỚI PHỤ LỤC 3.`;
    } else {
      appendixInstruction = `
      📌 ĐÃ KHỚP BÀI HỌC TRONG PHỤ LỤC 3 (Phụ lục 3 hiện chỉ có mã NLS chuẩn, chưa có cột/mã ATM riêng):
      - Hàng khớp trong Phụ lục 3: ${appMatch.matchedRow}
      - Mã NLS gốc từ Phụ lục 3: ${appMatch.nlsCodes.join(', ') || '(theo hàng khớp)'}
      -> HÃY GIỮ ĐÚNG CÁC MÃ NLS TRONG PHỤ LỤC 3 ĐỂ LÀM ĐIỂM NEO PHÁP LÝ [B], SAU ĐÓ MỞ RỘNG TÍCH HỢP 1 (TỐI ĐA 2) NHÓM ATM PHÙ HỢP NHẤT VỚI BÀI HỌC VÀ CẶP MÃ TT02 TƯƠNG ỨNG (${band}).`;
    }
  } else if (appMatch?.hasAnyAtmInDocument) {
    appendixInstruction = `
      📌 PHỤ LỤC 3 CÓ DỮ LIỆU ATM: Hãy rà soát kỹ "NỘI DUNG PHÂN PHỐI CHƯƠNG TRÌNH / PHỤ LỤC 3" bên trên để tìm đúng tên bài học/tiết học gốc. Nếu bài học trong Phụ lục 3 có dòng ATM... hãy dùng CHÍNH XÁC mã và YCCĐ ATM đó; nếu bài học trong Phụ lục 3 chỉ có mã NLS thường mà không ghi ATM${options.atmSyncMode === 'always' ? ', bổ sung thêm 1 nhóm ATM phù hợp với bài học theo yêu cầu giáo viên' : ', chỉ tích hợp đúng mã NLS của bài học đó để khớp Phụ lục 3'}.`;
  }

  // Filter ATM table descriptions to the right grade band
  const relevantGroups = manualSelected.length > 0
    ? ATM_GROUPS.filter(g => manualSelected.includes(g.code))
    : ATM_GROUPS;

  const atmReferenceLines = relevantGroups.map(g => {
    const bandText = (band === 'CB1' || band === 'CB2')
      ? g.cbDesc
      : band === 'TC1'
        ? g.tc1Desc
        : band === 'TC2'
          ? g.tc2Desc
          : g.nc1Desc;
    return `- ${g.code} (${g.name} | Mã NLS TT02 nền: ${g.nlsCodes.join('; ')}): ${g.coreFocus}\n  + YCCĐ ${levelLabel}: ${bandText}`;
  }).join('\n');

  return `
=========================================================
🛡️ HỆ THỐNG TÍCH HỢP GIÁO DỤC AN TOÀN MẠNG TOÀN DIỆN (ATM) TRONG NĂNG LỰC SỐ (CHUẨN BGDĐT - CV 3456 & TT02/2025):
- Môn học hiện tại: ${subject || 'Tự xác định theo giáo án gốc'} | Trình độ: ${levelLabel} (BẮT BUỘC chỉ dùng hậu tố mã ${band}).
- Định hướng tích hợp ATM tự nhiên cho môn "${subject || 'hiện tại'}": ${subjGuide.hooks}
  (Nhóm ATM ưu tiên cho môn này: ${manualSelected.length > 0 ? manualSelected.join(', ') + ' [GV đã chọn thủ công]' : subjGuide.recommended.join(', ')}).
${appendixInstruction}

QUY TẮC SƯ PHẠM BẮT BUỘC KHI TÍCH HỢP ATM:
1. SỐ LƯỢNG HỢP LÝ (KHÔNG NHỒI NHÉT):
   - Nếu không phải chỉ định cụ thể nhiều mã trong Phụ lục 3/GV, chỉ chọn **1 (tối đa 2) nhóm ATM** kết nối tự nhiên nhất với kiến thức bài học. CẤM ghép gượng ép vào bài học thuần kỹ thuật không liên quan.
2. CẤU TRÚC MỤC TIÊU CHUẨN **A – B – C** DƯỚI MỤC NĂNG LỰC SỐ (Phần I. Mục tiêu -> 2. Năng lực -> Năng lực số):
   - Diễn đạt kết hợp đủ 3 thành tố: **[A] YCCĐ môn học** + **[B] Chỉ báo NLS TT02 (${band})** + **[C] Hành vi/YCCĐ An toàn mạng đo lường được** (kèm mã cặp đúng chuẩn như Phụ lục 3: \`ATM1 - 1.1.TC1b: ...\`, \`ATM4 - 4.1.TC1b: ...\`).
   - TUYỆT ĐỐI KHÔNG chỉ viết mỗi mã khô khan (như "Phát triển ATM1"), phải nêu rõ: HS làm gì + với ngữ liệu gì + minh chứng/sản phẩm gì. Dùng động từ đo được (nhận diện, kiểm chứng, phân biệt, giải thích, lập kịch bản, thiết lập).
3. TRÌNH BÀY MÀU ĐỎ ĐÚNG CHUẨN PHỤ LỤC 3 & PHỤ LỤC 4:
   - Toàn bộ dòng chỉ báo ATM trong phần Mục tiêu (dưới Năng lực số) và hoạt động lồng ghép ATM trong phần III. Tiến trình dạy học dùng định dạng ${redWrap}:
     + Ở Mục tiêu (dưới Năng lực số): \`*ATM[Số] - [Mã NLS]: [Mô tả YCCĐ theo cấu trúc A-B-C gắn với bài học]\`
     + Ở Tiến trình dạy học (gắn trực tiếp vào Bước thực hiện & Sản phẩm của hoạt động phù hợp): \`*Tích hợp NLS - An toàn mạng (ATM[Số] - [Mã NLS]): [Nhiệm vụ/tình huống giả định cụ thể, bước thực hiện và sản phẩm minh chứng của HS]\`
4. AN TOÀN TÂM LÍ & PHƯƠNG PHÁP SƯ PHẠM:
   - Mọi tình huống nhạy cảm (bắt nạt mạng, dụ dỗ trực tuyến, lừa đảo, lộ ảnh...) BẮT BUỘC dùng **tình huống giả định/ẩn danh**, tuyệt đối không ép học sinh kể trải nghiệm đau buồn thật trước lớp, không đổ lỗi cho nạn nhân.
   - Khi dạy về AI (ATM7): nhắc rõ không nhập thông tin cá nhân nhạy cảm và kiểm chứng bằng >=2 nguồn độc lập; phù hợp độ tuổi (HS <16 tuổi không yêu cầu lập tài khoản mạng xã hội ngoài luồng theo NĐ 147/2024).

BẢNG TRA CỨU 8 NHÓM NỘI DUNG ATM CHUẨN (${levelLabel}):
${atmReferenceLines}
=========================================================
`;
};
