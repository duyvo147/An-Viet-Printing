import { ContractClause, ContractType } from '../types';

export const formatVND = (amount: number): string => {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
};

export const formatNumberDots = (amount: number): string => {
  return new Intl.NumberFormat('vi-VN').format(Math.round(amount));
};

const CHU_SO = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const TIEN_TO = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

function readThreeDigits(baso: number, showZeroHundred: boolean): string {
  const tram = Math.floor(baso / 100);
  const chuc = Math.floor((baso % 100) / 10);
  const donvi = baso % 10;
  let ketQua = '';

  if (tram === 0 && chuc === 0 && donvi === 0) return '';

  if (tram !== 0 || showZeroHundred) {
    ketQua += CHU_SO[tram] + ' trăm ';
    if (chuc === 0 && donvi !== 0) ketQua += 'lẻ ';
  }

  if (chuc !== 0 && chuc !== 1) {
    ketQua += CHU_SO[chuc] + ' mươi ';
    if (chuc === 0 && donvi !== 0) ketQua += 'lẻ ';
  }

  if (chuc === 1) {
    ketQua += 'mười ';
  }

  switch (donvi) {
    case 1:
      if (chuc !== 0 && chuc !== 1) {
        ketQua += 'mốt';
      } else {
        ketQua += CHU_SO[donvi];
      }
      break;
    case 5:
      if (chuc === 0) {
        ketQua += CHU_SO[donvi];
      } else {
        ketQua += 'lăm';
      }
      break;
    default:
      if (donvi !== 0) {
        ketQua += CHU_SO[donvi];
      }
      break;
  }

  return ketQua.trim();
}

export function numberToVietnameseWords(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded === 0) return 'Không đồng';
  if (rounded < 0) return 'Âm ' + numberToVietnameseWords(Math.abs(rounded)).toLowerCase();

  let temp = rounded;
  const groups: number[] = [];
  while (temp > 0) {
    groups.push(temp % 1000);
    temp = Math.floor(temp / 1000);
  }

  let result = '';
  for (let i = groups.length - 1; i >= 0; i--) {
    const groupVal = groups[i];
    if (groupVal > 0) {
      const showZeroHundred = i < groups.length - 1;
      const text = readThreeDigits(groupVal, showZeroHundred);
      result += text + (TIEN_TO[i] ? ' ' + TIEN_TO[i] : '') + ' ';
    }
  }

  const trimmed = result.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1) + ' đồng chẵn';
}

export interface ContractTemplateParams {
  orderCode: string;
  subTotal: number;
  vatRate: number;
  vatAmount: number;
  totalAmount: number;
  depositPercent: number;
  paymentTermDays: number;
  deliveryTime: string;
  deliveryAddress: string;
  effectiveDuration: string;
}

export function buildDefaultClauses(type: ContractType, params: ContractTemplateParams): ContractClause[] {
  const {
    orderCode,
    subTotal,
    vatRate,
    vatAmount,
    totalAmount,
    depositPercent,
    paymentTermDays,
    deliveryTime,
    deliveryAddress,
    effectiveDuration,
  } = params;

  const remainPercent = Math.max(0, 100 - depositPercent);
  const depositAmount = Math.round((totalAmount * depositPercent) / 100);
  const remainAmount = Math.max(0, totalAmount - depositAmount);
  const orderRefText = orderCode ? ` (theo Bảng báo giá đính kèm mã số ${orderCode})` : '';

  if (type === 'principle') {
    return [
      {
        title: 'ĐIỀU 1: ĐỐI TƯỢNG VÀ PHẠM VI HỢP ĐỒNG',
        content:
          `1.1. Bên A đồng ý đặt hàng và Bên B đồng ý cung cấp dịch vụ thiết kế, in ấn và gia công các ấn phẩm (catalogue, tờ rơi, bao bì, tem nhãn, ấn phẩm văn phòng và các sản phẩm in ấn khác theo yêu cầu của Bên A) trong thời hạn hiệu lực của Hợp đồng này.\n` +
          `1.2. Đơn hàng cụ thể sẽ được hai bên xác nhận thông qua Bảng báo giá đính kèm${orderRefText}, Đơn đặt hàng hoặc xác nhận qua Email/Zalo chính thức của người có thẩm quyền hai bên.`
      },
      {
        title: 'ĐIỀU 2: QUY CÁCH, SỐ LƯỢNG VÀ ĐƠN GIÁ',
        content:
          `2.1. Quy cách kỹ thuật, chất liệu giấy, kích thước, số lượng, đơn giá và thành tiền cho từng đợt đặt hàng được thể hiện chi tiết tại Bảng báo giá đính kèm (Phụ lục hợp đồng).\n` +
          `2.2. Đối với đơn hàng hiện tại${orderRefText}, giá trị tạm tính là ${formatNumberDots(subTotal)} VNĐ, thuế GTGT (${vatRate}%): ${formatNumberDots(vatAmount)} VNĐ, tổng cộng: ${formatNumberDots(totalAmount)} VNĐ (Bằng chữ: ${numberToVietnameseWords(totalAmount)}).\n` +
          `2.3. Bảng báo giá đính kèm và các phụ lục phát sinh (nếu có) là bộ phận không thể tách rời của Hợp đồng nguyên tắc này.`
      },
      {
        title: 'ĐIỀU 3: THỜI GIAN, ĐỊA ĐIỂM GIAO NHẬN VÀ NGHIỆM THU',
        content:
          `3.1. Thời gian giao hàng: ${deliveryTime || 'Theo thỏa thuận trên từng đơn hàng cụ thể kể từ ngày Bên A duyệt file thiết kế và thanh toán tạm ứng'}.\n` +
          `3.2. Địa điểm giao hàng: ${deliveryAddress || 'Tại địa chỉ của Bên A hoặc theo chỉ định của Bên A'}.\n` +
          `3.3. Khi giao nhận hàng hóa, đại diện hai bên cùng kiểm tra số lượng, quy cách, chất lượng thành phẩm và ký Biên bản giao nhận / Phiếu giao hàng làm căn cứ nghiệm thu và thanh toán.`
      },
      {
        title: 'ĐIỀU 4: PHƯƠNG THỨC VÀ THỜI HẠN THANH TOÁN',
        content:
          `4.1. Đồng tiền thanh toán: Việt Nam Đồng (VNĐ). Hình thức thanh toán: Chuyển khoản vào tài khoản ngân hàng của Bên B nêu tại phần đầu Hợp đồng hoặc tiền mặt theo quy định.\n` +
          `4.2. Tiến độ thanh toán từng đơn hàng:\n` +
          `- Đợt 1 (Tạm ứng): Bên A tạm ứng ${depositPercent}% tổng giá trị đơn hàng ngay sau khi xác nhận đặt hàng và duyệt mẫu in.\n` +
          `- Đợt 2 (Thanh toán phần còn lại): Bên A thanh toán ${remainPercent}% giá trị còn lại trong vòng ${paymentTermDays} ngày kể từ ngày nhận đủ hàng hóa và hóa đơn GTGT hợp lệ của Bên B.`
      },
      {
        title: 'ĐIỀU 5: QUYỀN VÀ NGHĨA VỤ CỦA HAI BÊN',
        content:
          `5.1. Quyền và nghĩa vụ của Bên A:\n` +
          `- Cung cấp file thiết kế chuẩn hoặc thông tin nội dung cần in ấn kịp thời; kiểm tra kỹ nội dung, chính tả và ký/xác nhận duyệt mẫu trước khi Bên B tiến hành sản xuất.\n` +
          `- Chịu hoàn toàn trách nhiệm trước pháp luật về bản quyền, sở hữu trí tuệ, nhãn hiệu và nội dung của sản phẩm đặt in.\n` +
          `- Cử người tiếp nhận hàng hóa và thanh toán đầy đủ, đúng hạn theo quy định tại Điều 4.\n` +
          `5.2. Quyền và nghĩa vụ của Bên B:\n` +
          `- Thực hiện in ấn, gia công đúng chất liệu, quy cách, màu sắc tương đối theo mẫu đã duyệt, đủ số lượng và đúng tiến độ đã cam kết.\n` +
          `- Bảo mật tuyệt đối file thiết kế, dữ liệu khách hàng và thông tin kinh doanh của Bên A.\n` +
          `- Xuất hóa đơn tài chính (VAT) hợp lệ theo đúng quy định pháp luật hiện hành.\n` +
          `- Chịu trách nhiệm in lại hoặc khắc phục miễn phí đối với các sản phẩm lỗi kỹ thuật do quá trình in ấn, gia công của Bên B gây ra.`
      },
      {
        title: 'ĐIỀU 6: THỜI HẠN HIỆU LỰC VÀ CHẤM DỨT HỢP ĐỒNG',
        content:
          `6.1. Hợp đồng nguyên tắc này có thời hạn hiệu lực là ${effectiveDuration || '01 (một) năm kể từ ngày ký'}.\n` +
          `6.2. Trước ngày hết hạn 15 (mười lăm) ngày, nếu không bên nào có văn bản đề nghị chấm dứt hợp đồng thì Hợp đồng này mặc nhiên được gia hạn thêm 01 (một) năm tiếp theo với các điều khoản tương tự.\n` +
          `6.3. Một trong hai bên có quyền đơn phương chấm dứt hợp đồng nếu bên kia vi phạm nghiêm trọng nghĩa vụ hợp đồng mà không khắc phục trong vòng 07 ngày kể từ ngày nhận được thông báo bằng văn bản.`
      },
      {
        title: 'ĐIỀU 7: ĐIỀU KHOẢN CHUNG',
        content:
          `7.1. Hai bên cam kết thực hiện nghiêm túc các điều khoản đã ký kết. Mọi sửa đổi, bổ sung Hợp đồng phải được lập thành văn bản có xác nhận của đại diện có thẩm quyền hai bên.\n` +
          `7.2. Mọi tranh chấp phát sinh trong quá trình thực hiện hợp đồng sẽ được giải quyết trước hết bằng thương lượng, hòa giải trên tinh thần hợp tác. Nếu không thể thỏa thuận được, một trong hai bên có quyền đưa vụ việc ra Tòa án nhân dân có thẩm quyền tại TP. Hồ Chí Minh để giải quyết.\n` +
          `7.3. Hợp đồng này được lập thành 02 (hai) bản tiếng Việt có giá trị pháp lý như nhau, mỗi bên giữ 01 (một) bản để thực hiện.`
      }
    ];
  }

  return [
    {
      title: 'ĐIỀU 1: NỘI DUNG HÀNG HÓA VÀ GIÁ TRỊ HỢP ĐỒNG',
      content:
        `1.1. Bên A đồng ý đặt hàng và Bên B đồng ý thực hiện thiết kế, in ấn và gia công hoàn thiện các hạng mục ấn phẩm theo đúng quy cách, số lượng và đơn giá chi tiết tại Bảng báo giá đính kèm${orderRefText}.\n` +
        `1.2. Tổng giá trị Hợp đồng:\n` +
        `- Tổng tiền hàng trước thuế: ${formatNumberDots(subTotal)} VNĐ\n` +
        `- Thuế giá trị gia tăng (VAT ${vatRate}%): ${formatNumberDots(vatAmount)} VNĐ\n` +
        `- Tổng giá trị thanh toán: ${formatNumberDots(totalAmount)} VNĐ\n` +
        `(Bằng chữ: ${numberToVietnameseWords(totalAmount)}).\n` +
        `1.3. Bảng báo giá đính kèm là phụ lục không thể tách rời của Hợp đồng in ấn này.`
    },
    {
      title: 'ĐIỀU 2: QUY CÁCH KỸ THUẬT, CHẤT LƯỢNG VÀ DUYỆT MẪU',
      content:
        `2.1. Sản phẩm phải đảm bảo đúng chủng loại giấy, định lượng, kích thước, màu sắc, quy cách gia công thành phẩm như đã thỏa thuận trong Bảng báo giá đính kèm và file thiết kế cuối cùng được Bên A xác nhận duyệt in.\n` +
        `2.2. Trước khi in hàng loạt, Bên B gửi file chốt hoặc bản in test (nếu có yêu cầu) để Bên A kiểm tra và xác nhận. Bên B không chịu trách nhiệm đối với các sai sót về nội dung, chính tả hoặc bố cục đã được Bên A duyệt trước khi sản xuất.`
    },
    {
      title: 'ĐIỀU 3: THỜI GIAN, ĐỊA ĐIỂM GIAO HÀNG VÀ NGHIỆM THU',
      content:
        `3.1. Thời gian giao hàng: ${deliveryTime || 'Trong vòng 03 - 05 ngày làm việc kể từ ngày ký hợp đồng, duyệt file in và nhận đủ tiền tạm ứng'}.\n` +
        `3.2. Địa điểm giao hàng: ${deliveryAddress || 'Tại địa chỉ của Bên A'}.\n` +
        `3.3. Sản phẩm được đóng gói cẩn thận, đảm bảo không hư hỏng, ẩm ướt trong quá trình vận chuyển. Đại diện hai bên kiểm đếm số lượng, kiểm tra chất lượng và ký Phiếu giao hàng khi bàn giao.`
    },
    {
      title: 'ĐIỀU 4: PHƯƠNG THỨC VÀ TIẾN ĐỘ THANH TOÁN',
      content:
        `4.1. Hình thức thanh toán: Chuyển khoản vào tài khoản ngân hàng của Bên B ghi tại phần đầu Hợp đồng hoặc tiền mặt (theo quy định pháp luật).\n` +
        `4.2. Tiến độ thanh toán:\n` +
        `- Đợt 1 (Tạm ứng ${depositPercent}%): Bên A thanh toán số tiền ${formatNumberDots(depositAmount)} VNĐ ngay sau khi hai bên ký Hợp đồng và Bên A duyệt mẫu in.\n` +
        `- Đợt 2 (Tất toán ${remainPercent}%): Bên A thanh toán số tiền còn lại là ${formatNumberDots(remainAmount)} VNĐ trong vòng ${paymentTermDays} ngày kể từ ngày nhận đủ hàng hóa theo Phiếu giao hàng và Hóa đơn GTGT hợp lệ do Bên B phát hành.`
    },
    {
      title: 'ĐIỀU 5: QUYỀN VÀ TRÁCH NHIỆM CỦA CÁC BÊN',
      content:
        `5.1. Trách nhiệm của Bên A:\n` +
        `- Cung cấp đầy đủ thông tin, file thiết kế đạt chuẩn in ấn và xác nhận duyệt mẫu kịp tiến độ.\n` +
        `- Chịu hoàn toàn trách nhiệm về tính hợp pháp, bản quyền sở hữu trí tuệ đối với logo, hình ảnh, nội dung in trên sản phẩm.\n` +
        `- Bố trí nhân sự nhận hàng và thực hiện thanh toán đúng thời hạn cam kết.\n` +
        `5.2. Trách nhiệm của Bên B:\n` +
        `- Đảm bảo chất lượng in ấn sắc nét, đúng quy cách kỹ thuật và giao hàng đúng thời hạn đã thỏa thuận.\n` +
        `- Bảo mật file thiết kế và thông tin đơn hàng của Bên A; không sử dụng mẫu mã của Bên A cho mục đích thương mại khác khi chưa được sự đồng ý.\n` +
        `- Thực hiện đổi mới, in bù đối với số lượng sản phẩm bị lỗi kỹ thuật in ấn hoặc gia công thuộc lỗi của Bên B.`
    },
    {
      title: 'ĐIỀU 6: PHẠT VI PHẠM VÀ GIẢI QUYẾT TRANH CHẤP',
      content:
        `6.1. Trường hợp phát sinh thay đổi về số lượng hoặc quy cách trong quá trình thực hiện, hai bên phải thống nhất bằng văn bản hoặc phụ lục hợp đồng.\n` +
        `6.2. Nếu một trong hai bên chậm thực hiện nghĩa vụ giao hàng hoặc thanh toán mà không thuộc trường hợp bất khả kháng, hai bên cùng trao đổi biện pháp khắc phục hợp lý trên tinh thần hợp tác.\n` +
        `6.3. Mọi tranh chấp phát sinh ưu tiên giải quyết thông qua thương lượng trực tiếp; nếu không đạt được thỏa thuận thì chuyển Tòa án nhân dân có thẩm quyền tại TP. Hồ Chí Minh giải quyết theo quy định của pháp luật.`
    },
    {
      title: 'ĐIỀU 7: HIỆU LỰC HỢP ĐỒNG',
      content:
        `7.1. Hợp đồng này có hiệu lực kể từ ngày ký và tự động hết hiệu lực (thanh lý) sau khi hai bên hoàn tất việc giao nhận hàng hóa và thanh toán đầy đủ 100% giá trị Hợp đồng.\n` +
        `7.2. Hợp đồng được lập thành 02 (hai) bản có giá trị pháp lý như nhau, mỗi bên giữ 01 (một) bản để làm căn cứ thực hiện.`
    }
  ];
}
