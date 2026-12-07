import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import {
  FileText,
  Printer,
  Save,
  Search,
  Check,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Trash2,
  Eye,
  FileDown,
  Plus,
  X,
  Building2,
  UserCheck,
  ClipboardList,
  Edit3
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { Contract, ContractClause, ContractType, Order, PrintConfig } from '../types';
import { buildDefaultClauses, formatNumberDots, formatVND, numberToVietnameseWords } from '../utils/contractTemplates';

interface ContractsPageProps {
  orders: Order[];
  contracts: Contract[];
  printConfig: PrintConfig;
  userRole?: string;
  onSaveContract: (contractData: Omit<Contract, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>, existingId?: string) => Promise<string | void>;
  onDeleteContract: (id: string) => Promise<void>;
}

const PARTY_B_STORAGE_KEY = 'avp_contract_party_b_defaults';

interface PartyBDefaults {
  partyBName: string;
  partyBAddress: string;
  partyBTaxId: string;
  partyBPhone: string;
  partyBEmail: string;
  partyBRepresentative: string;
  partyBPosition: string;
}

const DEFAULT_PARTY_B: PartyBDefaults = {
  partyBName: 'CÔNG TY TNHH TM-DV-SX AN VIỆT SOLUTION',
  partyBAddress: '103A Quách Đình Bảo, P. Phú Thạnh, TP. Hồ Chí Minh',
  partyBTaxId: '',
  partyBPhone: '',
  partyBEmail: 'anviet.inan@gmail.com',
  partyBRepresentative: '',
  partyBPosition: 'Giám đốc',
};

function loadPartyBDefaults(): PartyBDefaults {
  try {
    const raw = localStorage.getItem(PARTY_B_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_PARTY_B, ...JSON.parse(raw) };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_PARTY_B;
}

function formatDateVietnamese(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-');
    return `ngày ${d} tháng ${m} năm ${y}`;
  }
  const now = new Date();
  return `ngày ${String(now.getDate()).padStart(2, '0')} tháng ${String(now.getMonth() + 1).padStart(2, '0')} năm ${now.getFullYear()}`;
}

function getOrderDisplayCode(order: Order): string {
  return order.orderCode || `AVP-OLD-${order.id.slice(-4).toUpperCase()}`;
}

function getStatusLabel(status: Order['status']): string {
  switch (status) {
    case 'quote': return 'Báo giá';
    case 'pending': return 'Chờ xử lý';
    case 'processing': return 'Đang in';
    case 'completed': return 'Hoàn thành';
    case 'cancelled': return 'Đã hủy';
    default: return status;
  }
}

export const ContractsPage: React.FC<ContractsPageProps> = ({
  orders,
  contracts,
  printConfig,
  userRole,
  onSaveContract,
  onDeleteContract,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const typeParam = searchParams.get('type');
  const orderIdParam = searchParams.get('orderId');

  const initialType: ContractType = typeParam === 'printing' ? 'printing' : 'principle';

  const [activeView, setActiveView] = useState<'editor' | 'saved'>('editor');
  const [editingContractId, setEditingContractId] = useState<string | null>(null);
  const [contractType, setContractType] = useState<ContractType>(initialType);

  // Order / Quote selection state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'quote'>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [showOrderDropdown, setShowOrderDropdown] = useState(false);

  // Saved contracts filter
  const [savedSearch, setSavedSearch] = useState('');
  const [savedTypeFilter, setSavedTypeFilter] = useState<'all' | ContractType>('all');

  // Form fields
  const partyBInit = useMemo(() => loadPartyBDefaults(), []);
  const [contractNumber, setContractNumber] = useState('');
  const [contractDate, setContractDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [location, setLocation] = useState('TP. Hồ Chí Minh');

  // Party A (extracted from selected order/quote)
  const [partyAName, setPartyAName] = useState('');
  const [partyAAddress, setPartyAAddress] = useState('');
  const [partyATaxId, setPartyATaxId] = useState('');
  const [partyAPhone, setPartyAPhone] = useState('');
  const [partyARepresentative, setPartyARepresentative] = useState('');
  const [partyAPosition, setPartyAPosition] = useState('Giám đốc');
  const [partyABankAccount, setPartyABankAccount] = useState('');
  const [partyABankName, setPartyABankName] = useState('');

  // Party B (An Viet Solution)
  const [partyBName, setPartyBName] = useState(partyBInit.partyBName);
  const [partyBAddress, setPartyBAddress] = useState(partyBInit.partyBAddress);
  const [partyBTaxId, setPartyBTaxId] = useState(partyBInit.partyBTaxId);
  const [partyBPhone, setPartyBPhone] = useState(partyBInit.partyBPhone);
  const [partyBEmail, setPartyBEmail] = useState(partyBInit.partyBEmail);
  const [partyBRepresentative, setPartyBRepresentative] = useState(partyBInit.partyBRepresentative);
  const [partyBPosition, setPartyBPosition] = useState(partyBInit.partyBPosition);
  const [partyBBankAccount, setPartyBBankAccount] = useState(printConfig?.bankAccountNumber || '90317874102');
  const [partyBBankName, setPartyBBankName] = useState(printConfig?.bankName || 'TMCP Tiên Phong (TP Bank)');
  const [partyBBankOwner, setPartyBBankOwner] = useState(printConfig?.bankAccountName || 'Công ty TNHH TM-DV-SX An Việt Solution');

  // Commercial terms
  const [effectiveDuration, setEffectiveDuration] = useState('01 (một) năm kể từ ngày ký');
  const [deliveryTime, setDeliveryTime] = useState('Trong vòng 03 - 05 ngày làm việc kể từ ngày duyệt file thiết kế và nhận tạm ứng');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [depositPercent, setDepositPercent] = useState(50);
  const [paymentTermDays, setPaymentTermDays] = useState(7);

  // Quotation snapshot
  const [quotationSnapshot, setQuotationSnapshot] = useState({
    items: [] as Order['items'],
    subTotal: 0,
    vatRate: 8,
    vatAmount: 0,
    totalAmount: 0,
  });
  const [orderCode, setOrderCode] = useState('');

  // Clauses & attachment controls
  const [clauses, setClauses] = useState<ContractClause[]>([]);
  const [hasCustomClauses, setHasCustomClauses] = useState(false);
  const [includeQuotationAttachment, setIncludeQuotationAttachment] = useState(true);
  const [pageBreakBeforeAttachment, setPageBreakBeforeAttachment] = useState(true);

  // UI toggles
  const [showPartyBSection, setShowPartyBSection] = useState(false);
  const [showClausesEditor, setShowClausesEditor] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Sync URL `?type=` changes when clicking sidebar links
  useEffect(() => {
    if (typeParam === 'principle' || typeParam === 'printing') {
      setContractType(typeParam);
      setActiveView('editor');
    }
  }, [typeParam]);

  // Keep bank defaults synced with printConfig when creating new contract
  useEffect(() => {
    if (!editingContractId && printConfig) {
      if (printConfig.bankAccountNumber) setPartyBBankAccount(printConfig.bankAccountNumber);
      if (printConfig.bankName) setPartyBBankName(printConfig.bankName);
      if (printConfig.bankAccountName) setPartyBBankOwner(printConfig.bankAccountName);
    }
  }, [printConfig, editingContractId]);

  // Generate default contract number when creating new or switching type
  useEffect(() => {
    if (!editingContractId) {
      const year = contractDate ? contractDate.slice(0, 4) : String(new Date().getFullYear());
      const sameTypeCount = contracts.filter(c => c.contractType === contractType).length + 1;
      const seq = String(sameTypeCount).padStart(2, '0');
      const suffix = contractType === 'principle' ? 'HĐNT-AVS' : 'HĐIA-AVS';
      setContractNumber(`${seq}/${year}/${suffix}`);
    }
  }, [contractType, contracts.length, editingContractId, contractDate]);

  // Rebuild default clauses automatically whenever parameters change (unless user edited clauses manually)
  useEffect(() => {
    if (hasCustomClauses) return;
    setClauses(
      buildDefaultClauses(contractType, {
        orderCode,
        subTotal: quotationSnapshot.subTotal,
        vatRate: quotationSnapshot.vatRate,
        vatAmount: quotationSnapshot.vatAmount,
        totalAmount: quotationSnapshot.totalAmount,
        depositPercent,
        paymentTermDays,
        deliveryTime,
        deliveryAddress: deliveryAddress || partyAAddress,
        effectiveDuration,
      })
    );
  }, [
    contractType,
    orderCode,
    quotationSnapshot,
    depositPercent,
    paymentTermDays,
    deliveryTime,
    deliveryAddress,
    partyAAddress,
    effectiveDuration,
    hasCustomClauses,
  ]);

  const applyOrderToContract = (order: Order) => {
    const code = getOrderDisplayCode(order);
    setSelectedOrderId(order.id);
    setOrderCode(code);
    setPartyAName(order.customerName || '');
    setPartyAAddress(order.customerAddress || '');
    setPartyATaxId(order.customerTaxId || '');
    setPartyAPhone(order.customerPhone || '');
    setDeliveryAddress(order.customerAddress || '');
    setQuotationSnapshot({
      items: order.items || [],
      subTotal: order.subTotal || 0,
      vatRate: order.vatRate ?? 8,
      vatAmount: order.vatAmount || 0,
      totalAmount: order.totalAmount || 0,
    });
    setHasCustomClauses(false);
    setShowOrderDropdown(false);
    setOrderSearch('');
  };

  // Handle ?orderId= param on mount or change
  useEffect(() => {
    if (orderIdParam && orders.length > 0) {
      const matched = orders.find(o => o.id === orderIdParam);
      if (matched) {
        applyOrderToContract(matched);
      }
    }
  }, [orderIdParam, orders]);

  // Filtered orders for picker
  const filteredOrders = useMemo(() => {
    return orders
      .filter(o => o.status !== 'cancelled')
      .filter(o => (orderStatusFilter === 'quote' ? o.status === 'quote' : true))
      .filter(o => {
        if (!orderSearch.trim()) return true;
        const q = orderSearch.toLowerCase();
        const code = getOrderDisplayCode(o).toLowerCase();
        return (
          code.includes(q) ||
          (o.customerName || '').toLowerCase().includes(q) ||
          (o.customerPhone || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [orders, orderSearch, orderStatusFilter]);

  const selectedOrder = useMemo(
    () => orders.find(o => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  );

  // Filtered saved contracts
  const filteredSavedContracts = useMemo(() => {
    return contracts.filter(c => {
      if (savedTypeFilter !== 'all' && c.contractType !== savedTypeFilter) return false;
      if (!savedSearch.trim()) return true;
      const q = savedSearch.toLowerCase();
      return (
        c.contractNumber.toLowerCase().includes(q) ||
        c.partyAName.toLowerCase().includes(q) ||
        (c.orderCode || '').toLowerCase().includes(q)
      );
    });
  }, [contracts, savedSearch, savedTypeFilter]);

  const handleSwitchContractType = (type: ContractType) => {
    setContractType(type);
    setHasCustomClauses(false);
    setSearchParams(prev => {
      prev.set('type', type);
      return prev;
    }, { replace: true });
  };

  const handleResetNewContract = () => {
    setEditingContractId(null);
    setSelectedOrderId('');
    setOrderCode('');
    setPartyAName('');
    setPartyAAddress('');
    setPartyATaxId('');
    setPartyAPhone('');
    setPartyARepresentative('');
    setPartyAPosition('Giám đốc');
    setPartyABankAccount('');
    setPartyABankName('');
    setDeliveryAddress('');
    setQuotationSnapshot({ items: [], subTotal: 0, vatRate: 8, vatAmount: 0, totalAmount: 0 });
    setHasCustomClauses(false);
    setActiveView('editor');
  };

  const handleLoadSavedContract = (c: Contract) => {
    setEditingContractId(c.id);
    setContractType(c.contractType);
    setContractNumber(c.contractNumber);
    setContractDate(c.contractDate);
    setLocation(c.location || 'TP. Hồ Chí Minh');
    setSelectedOrderId(c.orderId || '');
    setOrderCode(c.orderCode || '');
    setPartyAName(c.partyAName || '');
    setPartyAAddress(c.partyAAddress || '');
    setPartyATaxId(c.partyATaxId || '');
    setPartyAPhone(c.partyAPhone || '');
    setPartyARepresentative(c.partyARepresentative || '');
    setPartyAPosition(c.partyAPosition || 'Giám đốc');
    setPartyABankAccount(c.partyABankAccount || '');
    setPartyABankName(c.partyABankName || '');
    setPartyBName(c.partyBName || DEFAULT_PARTY_B.partyBName);
    setPartyBAddress(c.partyBAddress || DEFAULT_PARTY_B.partyBAddress);
    setPartyBTaxId(c.partyBTaxId || '');
    setPartyBPhone(c.partyBPhone || '');
    setPartyBEmail(c.partyBEmail || DEFAULT_PARTY_B.partyBEmail);
    setPartyBRepresentative(c.partyBRepresentative || '');
    setPartyBPosition(c.partyBPosition || 'Giám đốc');
    setPartyBBankAccount(c.partyBBankAccount || '');
    setPartyBBankName(c.partyBBankName || '');
    setPartyBBankOwner(c.partyBBankOwner || '');
    setEffectiveDuration(c.effectiveDuration || '01 (một) năm kể từ ngày ký');
    setDeliveryTime(c.deliveryTime || '');
    setDeliveryAddress(c.deliveryAddress || '');
    setDepositPercent(c.depositPercent ?? 50);
    setPaymentTermDays(c.paymentTermDays ?? 7);
    setClauses(c.clauses || []);
    setHasCustomClauses(true);
    setIncludeQuotationAttachment(c.includeQuotationAttachment ?? true);
    setPageBreakBeforeAttachment(c.pageBreakBeforeAttachment ?? true);
    setQuotationSnapshot(c.quotationSnapshot || { items: [], subTotal: 0, vatRate: 8, vatAmount: 0, totalAmount: 0 });
    setActiveView('editor');
  };

  const handleSave = async () => {
    if (!partyAName.trim()) {
      setSaveMessage('Vui lòng chọn đơn hàng/báo giá hoặc nhập tên khách hàng (Bên A) trước khi lưu.');
      setTimeout(() => setSaveMessage(null), 4000);
      return;
    }
    if (!contractNumber.trim()) {
      setSaveMessage('Vui lòng nhập số hợp đồng.');
      setTimeout(() => setSaveMessage(null), 4000);
      return;
    }

    setIsSaving(true);
    try {
      // Persist Party B defaults locally for convenience
      try {
        localStorage.setItem(
          PARTY_B_STORAGE_KEY,
          JSON.stringify({
            partyBName,
            partyBAddress,
            partyBTaxId,
            partyBPhone,
            partyBEmail,
            partyBRepresentative,
            partyBPosition,
          })
        );
      } catch {
        // ignore
      }

      const newId = await onSaveContract(
        {
          contractNumber: contractNumber.trim(),
          contractType,
          contractDate,
          location: location.trim() || 'TP. Hồ Chí Minh',
          orderId: selectedOrderId || '',
          orderCode: orderCode || '',
          partyAName: partyAName.trim(),
          partyAAddress: partyAAddress.trim(),
          partyATaxId: partyATaxId.trim(),
          partyAPhone: partyAPhone.trim(),
          partyARepresentative: partyARepresentative.trim(),
          partyAPosition: partyAPosition.trim(),
          partyABankAccount: partyABankAccount.trim(),
          partyABankName: partyABankName.trim(),
          partyBName: partyBName.trim() || DEFAULT_PARTY_B.partyBName,
          partyBAddress: partyBAddress.trim(),
          partyBTaxId: partyBTaxId.trim(),
          partyBPhone: partyBPhone.trim(),
          partyBEmail: partyBEmail.trim(),
          partyBRepresentative: partyBRepresentative.trim(),
          partyBPosition: partyBPosition.trim(),
          partyBBankAccount: partyBBankAccount.trim(),
          partyBBankName: partyBBankName.trim(),
          partyBBankOwner: partyBBankOwner.trim(),
          effectiveDuration,
          deliveryTime,
          deliveryAddress: deliveryAddress || partyAAddress,
          depositPercent,
          paymentTermDays,
          clauses,
          includeQuotationAttachment,
          pageBreakBeforeAttachment,
          quotationSnapshot,
        },
        editingContractId || undefined
      );

      if (newId && !editingContractId) {
        setEditingContractId(newId);
      }
      setSaveMessage('Đã lưu hợp đồng thành công!');
      setTimeout(() => setSaveMessage(null), 3500);
    } catch (err) {
      console.error(err);
      setSaveMessage('Có lỗi xảy ra khi lưu hợp đồng.');
      setTimeout(() => setSaveMessage(null), 4000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportWord = () => {
    const titleText = contractType === 'principle' ? 'HỢP ĐỒNG NGUYÊN TẮC' : 'HỢP ĐỒNG IN ẤN';
    const subTitleText =
      contractType === 'principle'
        ? 'V/v: Cung cấp dịch vụ thiết kế, in ấn và gia công thành phẩm'
        : 'V/v: Thực hiện in ấn và gia công ấn phẩm theo yêu cầu';

    const clausesHtml = clauses
      .map(
        c => `
        <div style="margin-top: 12px;">
          <p style="font-weight: bold; margin: 0 0 4px 0;">${c.title}</p>
          ${c.content
            .split('\n')
            .map(line => `<p style="margin: 2px 0; text-align: justify;">${line}</p>`)
            .join('')}
        </div>
      `
      )
      .join('');

    const itemsRowsHtml =
      quotationSnapshot.items.length > 0
        ? quotationSnapshot.items
            .map(
              (item, idx) => `
          <tr>
            <td style="border: 1px solid #333; padding: 6px; text-align: center;">${idx + 1}</td>
            <td style="border: 1px solid #333; padding: 6px;">
              <strong>${item.name}</strong>
              ${item.printingInfo ? `<br/><span style="font-size: 11px; font-style: italic; color: #444;">${item.printingInfo}</span>` : ''}
            </td>
            <td style="border: 1px solid #333; padding: 6px; text-align: center;">${item.unit || 'Cái'}</td>
            <td style="border: 1px solid #333; padding: 6px; text-align: center;">${item.quantity}</td>
            <td style="border: 1px solid #333; padding: 6px; text-align: right;">${formatNumberDots(item.price)}</td>
            <td style="border: 1px solid #333; padding: 6px; text-align: right; font-weight: bold;">${formatNumberDots(item.quantity * item.price)}</td>
          </tr>
        `
            )
            .join('')
        : `<tr><td colspan="6" style="border: 1px solid #333; padding: 10px; text-align: center;">Chưa có dữ liệu báo giá</td></tr>`;

    const attachmentHtml = includeQuotationAttachment
      ? `
      ${pageBreakBeforeAttachment ? '<br clear="all" style="page-break-before: always;" />' : '<hr style="margin: 24px 0;" />'}
      <div style="margin-top: 16px; font-family: 'Times New Roman', Times, serif;">
        <div style="border-bottom: 2px solid #ea580c; padding-bottom: 8px; margin-bottom: 14px;">
          <p style="margin: 0; font-weight: bold; font-size: 13pt; text-transform: uppercase;">${partyBName}</p>
          <p style="margin: 2px 0; font-size: 12pt;">Địa chỉ / Xưởng in: ${partyBAddress}</p>
          ${partyBEmail ? `<p style="margin: 2px 0; font-size: 12pt;">Email: ${partyBEmail}</p>` : ''}
        </div>
        <h2 style="text-align: center; font-size: 14pt; font-weight: bold; margin: 10px 0 4px 0; text-transform: uppercase;">
          PHỤ LỤC HỢP ĐỒNG - BẢNG BÁO GIÁ ĐÍNH KÈM
        </h2>
        <p style="text-align: center; font-size: 12pt; font-style: italic; margin: 0 0 14px 0;">
          (Đính kèm Hợp đồng số: ${contractNumber} - Mã báo giá/đơn hàng: ${orderCode || '---'})
        </p>
        <p style="margin: 3px 0; font-size: 13pt;"><strong>Khách hàng (Bên A):</strong> ${partyAName}</p>
        ${partyAAddress ? `<p style="margin: 3px 0; font-size: 13pt;"><strong>Địa chỉ:</strong> ${partyAAddress}</p>` : ''}
        ${partyATaxId ? `<p style="margin: 3px 0; font-size: 13pt;"><strong>Mã số thuế:</strong> ${partyATaxId}</p>` : ''}
        ${partyAPhone ? `<p style="margin: 3px 0; font-size: 13pt;"><strong>Điện thoại:</strong> ${partyAPhone}</p>` : ''}
        <table style="width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12pt; font-family: 'Times New Roman', Times, serif;">
          <thead>
            <tr style="background-color: #f3f4f6;">
              <th style="border: 1px solid #333; padding: 6px; width: 6%;">STT</th>
              <th style="border: 1px solid #333; padding: 6px; text-align: left; width: 40%;">Tên sản phẩm / Quy cách in ấn</th>
              <th style="border: 1px solid #333; padding: 6px; width: 10%;">ĐVT</th>
              <th style="border: 1px solid #333; padding: 6px; width: 10%;">SL</th>
              <th style="border: 1px solid #333; padding: 6px; text-align: right; width: 16%;">Đơn giá</th>
              <th style="border: 1px solid #333; padding: 6px; text-align: right; width: 18%;">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            ${itemsRowsHtml}
          </tbody>
        </table>
        <div style="margin-top: 12px; text-align: right; font-size: 13pt;">
          <p style="margin: 3px 0;">Tạm tính: <strong>${formatNumberDots(quotationSnapshot.subTotal)} VNĐ</strong></p>
          <p style="margin: 3px 0;">Thuế GTGT (${quotationSnapshot.vatRate}%): <strong>${formatNumberDots(quotationSnapshot.vatAmount)} VNĐ</strong></p>
          <p style="margin: 6px 0; font-size: 13.5pt;">TỔNG CỘNG THANH TOÁN: <strong>${formatNumberDots(quotationSnapshot.totalAmount)} VNĐ</strong></p>
          <p style="margin: 4px 0; font-size: 12.5pt; font-style: italic;">(Bằng chữ: ${numberToVietnameseWords(quotationSnapshot.totalAmount)})</p>
        </div>
        <table style="width: 100%; margin-top: 28px; border: none; font-size: 13pt; font-family: 'Times New Roman', Times, serif;">
          <tr>
            <td style="width: 50%; text-align: center; vertical-align: top;">
              <strong>XÁC NHẬN CỦA BÊN A</strong><br/>
              <span style="font-size: 12pt; font-style: italic;">(Ký, ghi rõ họ tên và đóng dấu)</span>
            </td>
            <td style="width: 50%; text-align: center; vertical-align: top;">
              <strong>XÁC NHẬN CỦA BÊN B</strong><br/>
              <span style="font-size: 12pt; font-style: italic;">(Ký, ghi rõ họ tên và đóng dấu)</span>
            </td>
          </tr>
        </table>
      </div>
    `
      : '';

    const contractTypeLabel = contractType === 'principle' ? 'Hợp đồng Nguyên tắc' : 'Hợp đồng in ấn';

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8" />
        <title>${titleText} - ${contractNumber}</title>
        <style>
          @page Section1 {
            size: A4;
            margin: 2cm 1.8cm 2.1cm 2.5cm;
            mso-header-margin: 1cm;
            mso-footer-margin: 1cm;
            mso-footer: f1;
          }
          div.Section1 { page: Section1; }
          body { font-family: "Times New Roman", Times, serif; font-size: 13pt; line-height: 1.45; color: #111; }
          p { margin: 4px 0; }
          table#hrdftrtbl { margin: 0in 0in 0in 900in; width: 1px; height: 1px; overflow: hidden; }
        </style>
      </head>
      <body>
        <div class="Section1">
          <div style="text-align: center;">
            <p style="font-weight: bold; font-size: 13pt; margin: 0;">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
            <p style="font-weight: bold; font-size: 13.5pt; margin: 2px 0;">Độc lập - Tự do - Hạnh phúc</p>
            <p style="margin: 2px 0; font-size: 12pt;">---***---</p>
            <h1 style="font-size: 15.5pt; font-weight: bold; margin: 14px 0 4px 0;">${titleText}</h1>
            <p style="font-style: italic; font-size: 13pt; margin: 0;">${subTitleText}</p>
            <p style="font-weight: bold; font-size: 13pt; margin: 4px 0 12px 0;">Số: ${contractNumber}</p>
          </div>

          <div style="font-style: italic; font-size: 13pt; margin-bottom: 10px; text-align: justify;">
            <p>- Căn cứ Bộ luật Dân sự số 91/2015/QH13 được Quốc hội nước Cộng hòa Xã hội Chủ nghĩa Việt Nam thông qua ngày 24/11/2015;</p>
            <p>- Căn cứ Luật Thương mại số 36/2005/QH11 được Quốc hội nước Cộng hòa Xã hội Chủ nghĩa Việt Nam thông qua ngày 14/06/2005;</p>
            <p>- Căn cứ nhu cầu và năng lực thực tế của hai bên.</p>
          </div>

          <p style="margin-bottom: 10px;">Hôm nay, ${formatDateVietnamese(contractDate)}, tại ${location}, chúng tôi gồm có:</p>

          <div style="margin-bottom: 10px;">
            <p style="font-weight: bold;">BÊN A (BÊN ĐẶT HÀNG): ${partyAName || '........................................................'}</p>
            <p>Địa chỉ: ${partyAAddress || '........................................................'}</p>
            <p>Mã số thuế: ${partyATaxId || '........................'} &nbsp;&nbsp;&nbsp; Điện thoại: ${partyAPhone || '........................'}</p>
            ${partyABankAccount ? `<p>Số tài khoản: ${partyABankAccount}${partyABankName ? ` tại ${partyABankName}` : ''}</p>` : ''}
            <p>Đại diện bởi: <strong>${partyARepresentative || '................................'}</strong> &nbsp;&nbsp;&nbsp; Chức vụ: <strong>${partyAPosition || '................'}</strong></p>
          </div>

          <div style="margin-bottom: 12px;">
            <p style="font-weight: bold;">BÊN B (BÊN CUNG CẤP): ${partyBName}</p>
            <p>Địa chỉ: ${partyBAddress}</p>
            <p>Mã số thuế: ${partyBTaxId || '........................'} &nbsp;&nbsp;&nbsp; Điện thoại: ${partyBPhone || '........................'} &nbsp;&nbsp;&nbsp; Email: ${partyBEmail}</p>
            <p>Số tài khoản: <strong>${partyBBankAccount}</strong> tại <strong>${partyBBankName}</strong> (Chủ TK: ${partyBBankOwner})</p>
            <p>Đại diện bởi: <strong>${partyBRepresentative || '................................'}</strong> &nbsp;&nbsp;&nbsp; Chức vụ: <strong>${partyBPosition || 'Giám đốc'}</strong></p>
          </div>

          <p style="font-style: italic; margin-bottom: 8px;">Sau khi bàn bạc, hai bên thống nhất ký kết Hợp đồng với các điều khoản như sau:</p>

          ${clausesHtml}

          <table style="width: 100%; margin-top: 28px; border: none; font-size: 13pt; font-family: 'Times New Roman', Times, serif;">
            <tr>
              <td style="width: 50%; text-align: center; vertical-align: top;">
                <strong>ĐẠI DIỆN BÊN A</strong><br/>
                <span style="font-size: 12pt; font-style: italic;">(Ký, ghi rõ họ tên và đóng dấu)</span>
                <div style="height: 75px;"></div>
                <strong>${partyARepresentative || ''}</strong>
              </td>
              <td style="width: 50%; text-align: center; vertical-align: top;">
                <strong>ĐẠI DIỆN BÊN B</strong><br/>
                <span style="font-size: 12pt; font-style: italic;">(Ký, ghi rõ họ tên và đóng dấu)</span>
                <div style="height: 75px;"></div>
                <strong>${partyBRepresentative || ''}</strong>
              </td>
            </tr>
          </table>

          ${attachmentHtml}
        </div>

        <table id="hrdftrtbl" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td>
              <div style="mso-element:footer" id="f1">
                <p class="MsoFooter" style="font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; color: #555555; border-top: 0.5pt solid #cccccc; padding-top: 4pt; margin: 0;">
                  Số hợp đồng: <strong>${contractNumber}</strong> (${contractTypeLabel}) &nbsp;|&nbsp; Trang <span style="mso-field-code:'PAGE'"></span>/<span style="mso-field-code:'NUMPAGES'"></span>
                </p>
              </div>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeNumber = contractNumber.replace(/[/\\?%*:|"<>]/g, '-');
    link.download = `${contractType === 'principle' ? 'Hop_dong_nguyen_tac' : 'Hop_dong_in_an'}_${safeNumber}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderContractFooterRow = (subtitle?: string) => (
    <>
      {/* Footer hiển thị trên màn hình xem trước */}
      <tfoot className="print:hidden">
        <tr>
          <td className="pt-4">
            <div className="border-t border-slate-300 pt-1.5 flex justify-between items-center text-[9.5pt] text-slate-600 font-times">
              <span>
                Số hợp đồng: <span className="font-bold text-slate-800">{contractNumber || '.../HĐ-AVS'}</span>
                {subtitle ? ` · ${subtitle}` : ''}
              </span>
              <span>{orderCode ? `Mã BG/ĐH: ${orderCode}` : partyBName}</span>
            </div>
          </td>
        </tr>
      </tfoot>
      {/* Vùng chừa trống cuối mỗi trang in để nội dung không đè lên footer cố định */}
      <tfoot className="hidden print:table-footer-group">
        <tr>
          <td>
            <div className="h-[14mm]" />
          </td>
        </tr>
      </tfoot>
    </>
  );

  const renderContractDocument = (forPrintModal = false) => (
    <div
      className={`bg-white text-slate-900 font-times leading-[1.45] ${
        forPrintModal
          ? 'max-w-[900px] mx-auto p-4 print:px-[10mm] print:py-[4mm] print:max-w-none print:w-full'
          : 'p-8 md:p-12 rounded-2xl border border-slate-200 shadow-sm'
      }`}
    >
      {/* Phần 1: Nội dung Hợp đồng (dùng table + tfoot để lặp Footer Số hợp đồng ở cuối mỗi trang khi in) */}
      <table className="w-full border-collapse text-[13pt]">
        <tbody>
          <tr>
            <td className="pb-2">
              <div className="text-center space-y-0.5">
                <p className="font-bold uppercase tracking-wide text-[13pt]">
                  CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                </p>
                <p className="font-bold text-[13.5pt]">Độc lập - Tự do - Hạnh phúc</p>
                <div className="w-44 mx-auto border-b border-slate-900 pt-1" />

                <div className="pt-5 pb-2">
                  <h2 className="text-[15.5pt] font-bold uppercase tracking-wide text-slate-900">
                    {contractType === 'principle' ? 'HỢP ĐỒNG NGUYÊN TẮC' : 'HỢP ĐỒNG IN ẤN'}
                  </h2>
                  <p className="italic text-slate-800 text-[13pt] mt-0.5">
                    {contractType === 'principle'
                      ? '(V/v: Cung cấp dịch vụ thiết kế, in ấn và gia công thành phẩm)'
                      : '(V/v: Thực hiện in ấn và gia công ấn phẩm theo yêu cầu)'}
                  </p>
                  <p className="font-bold mt-1.5 text-[13pt]">Số: {contractNumber || '.../HĐ-AVS'}</p>
                </div>
              </div>
            </td>
          </tr>

          <tr>
            <td className="pb-2">
              <div className="italic text-[13pt] space-y-1 text-slate-900 text-justify">
                <p>- Căn cứ Bộ luật Dân sự số 91/2015/QH13 được Quốc hội nước Cộng hòa Xã hội Chủ nghĩa Việt Nam thông qua ngày 24/11/2015;</p>
                <p>- Căn cứ Luật Thương mại số 36/2005/QH11 được Quốc hội nước Cộng hòa Xã hội Chủ nghĩa Việt Nam thông qua ngày 14/06/2005;</p>
                <p>- Căn cứ vào nhu cầu và năng lực thực tế của hai bên.</p>
              </div>
              <p className="pt-2 text-[13pt]">
                Hôm nay, <span className="font-bold">{formatDateVietnamese(contractDate)}</span>, tại{' '}
                <span className="font-bold">{location || 'TP. Hồ Chí Minh'}</span>, chúng tôi gồm có:
              </p>
            </td>
          </tr>

          {/* Thông tin Bên A */}
          <tr>
            <td className="pb-2">
              <div className="space-y-1 pt-1 text-[13pt]">
                <p className="font-bold uppercase text-slate-900">
                  BÊN A (BÊN ĐẶT HÀNG): {partyAName || '................................................................................'}
                </p>
                <div className="pl-2 space-y-0.5">
                  <p>
                    <span className="font-normal">Địa chỉ:</span>{' '}
                    {partyAAddress || '........................................................................................'}
                  </p>
                  <div className="flex flex-wrap gap-x-8 gap-y-0.5">
                    <p>
                      <span className="font-normal">Mã số thuế:</span> {partyATaxId || '........................'}
                    </p>
                    <p>
                      <span className="font-normal">Điện thoại:</span> {partyAPhone || '........................'}
                    </p>
                  </div>
                  {(partyABankAccount || partyABankName) && (
                    <p>
                      <span className="font-normal">Tài khoản số:</span> {partyABankAccount || '................'}{' '}
                      {partyABankName ? `tại ${partyABankName}` : ''}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-x-8 gap-y-0.5">
                    <p>
                      <span className="font-normal">Đại diện bởi:</span>{' '}
                      <span className="font-bold">{partyARepresentative || '................................'}</span>
                    </p>
                    <p>
                      <span className="font-normal">Chức vụ:</span>{' '}
                      <span className="font-bold">{partyAPosition || '................'}</span>
                    </p>
                  </div>
                </div>
              </div>
            </td>
          </tr>

          {/* Thông tin Bên B */}
          <tr>
            <td className="pb-2">
              <div className="space-y-1 pt-1 text-[13pt]">
                <p className="font-bold uppercase text-slate-900">BÊN B (BÊN CUNG CẤP): {partyBName}</p>
                <div className="pl-2 space-y-0.5">
                  <p>
                    <span className="font-normal">Địa chỉ:</span> {partyBAddress}
                  </p>
                  <div className="flex flex-wrap gap-x-8 gap-y-0.5">
                    <p>
                      <span className="font-normal">Mã số thuế:</span> {partyBTaxId || '........................'}
                    </p>
                    <p>
                      <span className="font-normal">Điện thoại:</span> {partyBPhone || '........................'}
                    </p>
                    {partyBEmail && (
                      <p>
                        <span className="font-normal">Email:</span> {partyBEmail}
                      </p>
                    )}
                  </div>
                  <p>
                    <span className="font-normal">Tài khoản số:</span>{' '}
                    <span className="font-bold">{partyBBankAccount}</span> tại{' '}
                    <span className="font-bold">{partyBBankName}</span> (Chủ TK: {partyBBankOwner})
                  </p>
                  <div className="flex flex-wrap gap-x-8 gap-y-0.5">
                    <p>
                      <span className="font-normal">Đại diện bởi:</span>{' '}
                      <span className="font-bold">{partyBRepresentative || '................................'}</span>
                    </p>
                    <p>
                      <span className="font-normal">Chức vụ:</span>{' '}
                      <span className="font-bold">{partyBPosition || 'Giám đốc'}</span>
                    </p>
                  </div>
                </div>
              </div>
              <p className="italic pt-2 text-[13pt]">
                Sau khi bàn bạc, hai bên thống nhất ký kết {contractType === 'principle' ? 'Hợp đồng nguyên tắc' : 'Hợp đồng in ấn'} với các điều khoản sau:
              </p>
            </td>
          </tr>

          {/* Các điều khoản (từng điều một hàng để ngắt trang tự nhiên) */}
          {clauses.map((clause, idx) => (
            <tr key={idx} className="break-inside-avoid">
              <td className="pb-2.5">
                <div className="space-y-1 text-[13pt]">
                  <h3 className="font-bold text-slate-900 uppercase text-[13pt]">{clause.title}</h3>
                  <div className="space-y-1 text-justify leading-[1.45]">
                    {clause.content.split('\n').map((line, lIdx) => (
                      <p key={lIdx}>{line}</p>
                    ))}
                  </div>
                </div>
              </td>
            </tr>
          ))}

          {/* Chữ ký hợp đồng */}
          <tr className="break-inside-avoid">
            <td>
              <div className="grid grid-cols-2 gap-8 pt-6 pb-4 text-center text-[13pt]">
                <div>
                  <p className="font-bold uppercase">ĐẠI DIỆN BÊN A</p>
                  <p className="text-[12pt] italic text-slate-700">(Ký, ghi rõ họ tên và đóng dấu)</p>
                  <div className="h-24" />
                  {partyARepresentative && <p className="font-bold">{partyARepresentative}</p>}
                </div>
                <div>
                  <p className="font-bold uppercase">ĐẠI DIỆN BÊN B</p>
                  <p className="text-[12pt] italic text-slate-700">(Ký, ghi rõ họ tên và đóng dấu)</p>
                  <div className="h-24" />
                  {partyBRepresentative && <p className="font-bold">{partyBRepresentative}</p>}
                </div>
              </div>
            </td>
          </tr>
        </tbody>
        {renderContractFooterRow(contractType === 'principle' ? 'Hợp đồng Nguyên tắc' : 'Hợp đồng in ấn')}
      </table>

      {/* Phần 2: Bảng báo giá đính kèm */}
      {includeQuotationAttachment && (
        <div
          className={`mt-10 pt-8 border-t-2 border-dashed border-slate-300 print:border-t-0 print:mt-0 ${
            pageBreakBeforeAttachment ? 'print:break-before-page print:pt-0' : 'print:pt-6'
          }`}
        >
          <table className="w-full border-collapse font-times">
            <tbody>
              <tr>
                <td>
                  <div className="flex justify-between items-start border-b-2 border-orange-500 pb-4 mb-6">
                    <div>
                      <h3 className="text-[13.5pt] font-bold text-slate-900 uppercase">{partyBName}</h3>
                      <p className="text-[12pt] text-slate-800 mt-0.5">Xưởng in / Địa chỉ: {partyBAddress}</p>
                      {partyBEmail && <p className="text-[12pt] text-slate-800">Email: {partyBEmail}</p>}
                    </div>
                    <div className="text-right">
                      <p className="text-[14pt] font-bold text-orange-600 uppercase">BẢNG BÁO GIÁ</p>
                      <p className="text-[12pt] font-bold text-slate-800">{orderCode || 'CHƯA CHỌN ĐƠN'}</p>
                    </div>
                  </div>

                  <div className="text-center mb-5">
                    <h4 className="text-[14pt] font-bold uppercase text-slate-900">
                      PHỤ LỤC HỢP ĐỒNG: BẢNG BÁO GIÁ ĐÍNH KÈM
                    </h4>
                    <p className="text-[12pt] italic text-slate-700 mt-0.5">
                      (Kèm theo {contractType === 'principle' ? 'Hợp đồng nguyên tắc' : 'Hợp đồng in ấn'} số:{' '}
                      <span className="font-bold">{contractNumber}</span>)
                    </p>
                  </div>

                  <div className="mb-5 text-[13pt] space-y-1 text-slate-900">
                    <p>
                      <span className="font-normal">Khách hàng (Bên A):</span>{' '}
                      <span className="font-bold">{partyAName || '---'}</span>
                      {partyAPhone ? <span className="ml-4 font-bold">· SĐT: {partyAPhone}</span> : null}
                    </p>
                    {partyAAddress && (
                      <p>
                        <span className="font-normal">Địa chỉ:</span> <span className="font-bold">{partyAAddress}</span>
                      </p>
                    )}
                    {partyATaxId && (
                      <p>
                        <span className="font-normal">Mã số thuế:</span> <span className="font-bold">{partyATaxId}</span>
                      </p>
                    )}
                  </div>

                  <table className="w-full border-collapse border border-slate-400 text-[12pt] leading-[1.35] mb-5">
                    <thead>
                      <tr className="bg-slate-100 text-slate-900">
                        <th className="border border-slate-400 py-2 px-2 text-center font-bold w-[6%]">STT</th>
                        <th className="border border-slate-400 py-2 px-3 text-left font-bold w-[40%]">Hạng mục / Quy cách in ấn</th>
                        <th className="border border-slate-400 py-2 px-2 text-center font-bold w-[10%]">ĐVT</th>
                        <th className="border border-slate-400 py-2 px-2 text-center font-bold w-[10%]">SL</th>
                        <th className="border border-slate-400 py-2 px-3 text-right font-bold w-[16%]">Đơn giá</th>
                        <th className="border border-slate-400 py-2 px-3 text-right font-bold w-[18%]">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody>
                      {quotationSnapshot.items.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="border border-slate-400 py-6 text-center text-slate-500 italic">
                            Chưa chọn báo giá / đơn hàng để trích xuất hạng mục
                          </td>
                        </tr>
                      ) : (
                        quotationSnapshot.items.map((item, idx) => (
                          <tr key={idx}>
                            <td className="border border-slate-400 py-2 px-2 text-center font-bold tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="border border-slate-400 py-2 px-3">
                              <p className="font-bold text-slate-900">{item.name}</p>
                              {item.printingInfo && (
                                <p className="text-[11.5pt] text-slate-700 italic mt-0.5">{item.printingInfo}</p>
                              )}
                            </td>
                            <td className="border border-slate-400 py-2 px-2 text-center">{item.unit || 'Cái'}</td>
                            <td className="border border-slate-400 py-2 px-2 text-center font-bold tabular-nums">
                              {item.quantity}
                            </td>
                            <td className="border border-slate-400 py-2 px-3 text-right tabular-nums">
                              {formatVND(item.price)}
                            </td>
                            <td className="border border-slate-400 py-2 px-3 text-right font-bold tabular-nums">
                              {formatVND(item.quantity * item.price)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>

                  <div className="flex flex-col items-end text-[13pt] space-y-1 mb-8">
                    <div className="w-80 flex justify-between">
                      <span className="text-slate-800">Tạm tính:</span>
                      <span className="font-bold tabular-nums">{formatVND(quotationSnapshot.subTotal)}</span>
                    </div>
                    <div className="w-80 flex justify-between">
                      <span className="text-slate-800">Thuế VAT ({quotationSnapshot.vatRate}%):</span>
                      <span className="font-bold tabular-nums">{formatVND(quotationSnapshot.vatAmount)}</span>
                    </div>
                    <div className="w-80 flex justify-between pt-2 border-t-2 border-slate-900 text-[13.5pt] font-bold">
                      <span>TỔNG CỘNG:</span>
                      <span className="tabular-nums">{formatVND(quotationSnapshot.totalAmount)}</span>
                    </div>
                    <p className="text-[12.5pt] italic text-slate-800 pt-1 text-right">
                      Bằng chữ: <span className="font-bold">{numberToVietnameseWords(quotationSnapshot.totalAmount)}</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-8 pt-4 text-center text-[13pt]">
                    <div>
                      <p className="font-bold uppercase">XÁC NHẬN CỦA BÊN A</p>
                      <p className="text-[12pt] italic text-slate-700">(Ký, ghi rõ họ tên và đóng dấu)</p>
                      <div className="h-20" />
                    </div>
                    <div>
                      <p className="font-bold uppercase">XÁC NHẬN CỦA BÊN B</p>
                      <p className="text-[12pt] italic text-slate-700">(Ký, ghi rõ họ tên và đóng dấu)</p>
                      <div className="h-20" />
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
            {renderContractFooterRow('Phụ lục Bảng báo giá đính kèm')}
          </table>
        </div>
      )}

      {/* Footer cố định tại vị trí cuối cùng của mỗi trang giấy khi in */}
      {forPrintModal && (
        <div className="hidden print:block contract-print-footer px-[10mm] pb-[2mm] pt-1 bg-white font-times">
          <div className="border-t border-slate-400 pt-1.5 flex justify-between items-center text-[9.5pt] text-slate-700">
            <span>
              Số hợp đồng: <span className="font-bold text-slate-900">{contractNumber || '.../HĐ-AVS'}</span> ·{' '}
              {contractType === 'principle' ? 'Hợp đồng Nguyên tắc' : 'Hợp đồng in ấn'}
            </span>
            <span>{orderCode ? `Mã BG/ĐH: ${orderCode}` : partyBName}</span>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Hợp đồng</h1>
          <p className="text-sm text-slate-500 mt-1">
            Soạn thảo Hợp đồng Nguyên tắc / Hợp đồng in ấn trích xuất từ báo giá đơn hàng
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Toggle */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveView('editor')}
              className={`px-3 py-1.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeView === 'editor'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Soạn hợp đồng
            </button>
            <button
              type="button"
              onClick={() => setActiveView('saved')}
              className={`px-3 py-1.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeView === 'saved'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Đã lưu ({contracts.length})
            </button>
          </div>

          {activeView === 'editor' && (
            <>
              <button
                type="button"
                onClick={handleResetNewContract}
                className="px-3 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Tạo mới
              </button>
              <button
                type="button"
                onClick={handleExportWord}
                className="px-3 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileDown className="w-4 h-4 text-sky-600" />
                Tải Word (.doc)
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {isSaving ? 'Đang lưu...' : editingContractId ? 'Cập nhật HĐ' : 'Lưu hợp đồng'}
              </button>
              <button
                type="button"
                onClick={() => setIsPrintModalOpen(true)}
                className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                In / Xuất PDF
              </button>
            </>
          )}
        </div>
      </div>

      {saveMessage && (
        <div
          className={`px-4 py-3 rounded-xl text-sm font-semibold border ${
            saveMessage.includes('thành công')
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {saveMessage}
        </div>
      )}

      {activeView === 'saved' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm theo số hợp đồng, tên khách hàng, mã đơn..."
                value={savedSearch}
                onChange={(e) => setSavedSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start">
              {[
                { id: 'all', label: 'Tất cả' },
                { id: 'principle', label: 'HĐ Nguyên tắc' },
                { id: 'printing', label: 'HĐ In ấn' },
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSavedTypeFilter(tab.id as any)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    savedTypeFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-5 font-semibold">Số hợp đồng</th>
                  <th className="py-3.5 px-4 font-semibold">Loại hợp đồng</th>
                  <th className="py-3.5 px-4 font-semibold">Khách hàng (Bên A)</th>
                  <th className="py-3.5 px-4 font-semibold">Mã báo giá/đơn</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Giá trị đính kèm</th>
                  <th className="py-3.5 px-4 font-semibold">Ngày ký</th>
                  <th className="py-3.5 px-5 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSavedContracts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <FileText className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                      <p className="font-medium text-slate-500">Chưa có hợp đồng nào được lưu</p>
                      <button
                        type="button"
                        onClick={handleResetNewContract}
                        className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
                      >
                        Soạn hợp đồng đầu tiên
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredSavedContracts.map(c => (
                    <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-5 font-mono font-bold text-slate-900">{c.contractNumber}</td>
                      <td className="py-3.5 px-4 text-slate-700 font-medium">
                        {c.contractType === 'principle' ? 'Hợp đồng Nguyên tắc' : 'Hợp đồng in ấn'}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900">{c.partyAName}</td>
                      <td className="py-3.5 px-4 font-mono text-indigo-600 font-semibold">
                        {c.orderCode || '---'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold tabular-nums text-slate-900">
                        {formatVND(c.quotationSnapshot?.totalAmount || 0)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 tabular-nums">
                        {/^\d{4}-\d{2}-\d{2}$/.test(c.contractDate)
                          ? c.contractDate.split('-').reverse().join('/')
                          : c.contractDate}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleLoadSavedContract(c)}
                            className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                            title="Mở / Chỉnh sửa"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleLoadSavedContract(c);
                              setIsPrintModalOpen(true);
                            }}
                            className="p-2 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                            title="Xem & In"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {userRole === 'admin' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Xóa hợp đồng ${c.contractNumber}?`)) {
                                  onDeleteContract(c.id);
                                }
                              }}
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Xóa hợp đồng"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Configuration & Extraction */}
          <div className="xl:col-span-5 space-y-5">
            {/* Contract Type Switcher */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-800">Loại hợp đồng</span>
                {editingContractId && (
                  <span className="text-xs font-semibold text-indigo-600">Đang chỉnh sửa bản đã lưu</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleSwitchContractType('principle')}
                  className={`py-2.5 px-3 text-sm font-bold rounded-lg transition-all ${
                    contractType === 'principle'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Hợp đồng Nguyên tắc
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchContractType('printing')}
                  className={`py-2.5 px-3 text-sm font-bold rounded-lg transition-all ${
                    contractType === 'printing'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Hợp đồng in ấn
                </button>
              </div>
            </div>

            {/* Extract from Order / Quote */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-indigo-600" />
                  Trích xuất từ Báo giá / Đơn hàng
                </label>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setOrderStatusFilter('all')}
                    className={`px-2 py-1 text-xs font-semibold rounded-md ${
                      orderStatusFilter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderStatusFilter('quote')}
                    className={`px-2 py-1 text-xs font-semibold rounded-md ${
                      orderStatusFilter === 'quote' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Chỉ Báo giá
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Tìm mã đơn/báo giá hoặc tên khách hàng..."
                  value={orderSearch}
                  onFocus={() => setShowOrderDropdown(true)}
                  onChange={(e) => {
                    setOrderSearch(e.target.value);
                    setShowOrderDropdown(true);
                  }}
                  className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
                {showOrderDropdown && (
                  <button
                    type="button"
                    onClick={() => setShowOrderDropdown(false)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}

                {showOrderDropdown && (
                  <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {filteredOrders.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">
                        Không tìm thấy báo giá hoặc đơn hàng phù hợp
                      </div>
                    ) : (
                      filteredOrders.map(o => {
                        const code = getOrderDisplayCode(o);
                        const isSelected = o.id === selectedOrderId;
                        return (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => applyOrderToContract(o)}
                            className={`w-full text-left px-3.5 py-2.5 hover:bg-indigo-50 transition-colors flex items-center justify-between gap-2 ${
                              isSelected ? 'bg-indigo-50' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-mono font-bold text-indigo-700">{code}</span>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-600 font-medium">{getStatusLabel(o.status)}</span>
                              </div>
                              <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                                {o.customerName}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-xs font-bold text-slate-900 tabular-nums">
                                {formatVND(o.totalAmount)}
                              </p>
                              <p className="text-[11px] text-slate-500">{o.items?.length || 0} hạng mục</p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {selectedOrder && (
                <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-xl flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-indigo-900 truncate">
                      Đã liên kết: <span className="font-mono">{orderCode}</span> · {selectedOrder.customerName}
                    </p>
                    <p className="text-indigo-700 mt-0.5 tabular-nums">
                      {quotationSnapshot.items.length} hạng mục · Tổng {formatVND(quotationSnapshot.totalAmount)} (VAT {quotationSnapshot.vatRate}%)
                    </p>
                  </div>
                  <Check className="w-4 h-4 text-indigo-600 shrink-0" />
                </div>
              )}
            </div>

            {/* General Contract Metadata & Commercial Terms */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
              <h3 className="text-sm font-bold text-slate-800">Thông tin hợp đồng & Thanh toán</h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Số hợp đồng</label>
                  <input
                    type="text"
                    value={contractNumber}
                    onChange={(e) => setContractNumber(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Ngày ký hợp đồng</label>
                  <input
                    type="date"
                    value={contractDate}
                    onChange={(e) => setContractDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Tạm ứng (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={depositPercent}
                    onChange={(e) => setDepositPercent(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold tabular-nums focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Thanh toán trong (ngày)</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={paymentTermDays}
                    onChange={(e) => setPaymentTermDays(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold tabular-nums focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {contractType === 'principle' && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Thời hạn hiệu lực hợp đồng</label>
                  <input
                    type="text"
                    value={effectiveDuration}
                    onChange={(e) => setEffectiveDuration(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600">Thời gian giao hàng</label>
                <input
                  type="text"
                  value={deliveryTime}
                  onChange={(e) => setDeliveryTime(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600">Địa điểm giao hàng</label>
                <input
                  type="text"
                  placeholder="Mặc định lấy theo địa chỉ Bên A..."
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Party A (Extracted Customer Info) */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-indigo-600" />
                Thông tin Bên A (Khách hàng)
              </h3>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600">Tên đơn vị / Khách hàng *</label>
                <input
                  type="text"
                  placeholder="Tự động trích xuất từ báo giá/đơn hàng..."
                  value={partyAName}
                  onChange={(e) => setPartyAName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600">Địa chỉ</label>
                <input
                  type="text"
                  value={partyAAddress}
                  onChange={(e) => setPartyAAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Mã số thuế</label>
                  <input
                    type="text"
                    value={partyATaxId}
                    onChange={(e) => setPartyATaxId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Điện thoại</label>
                  <input
                    type="text"
                    value={partyAPhone}
                    onChange={(e) => setPartyAPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Người đại diện</label>
                  <input
                    type="text"
                    placeholder="Ông/Bà..."
                    value={partyARepresentative}
                    onChange={(e) => setPartyARepresentative(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Chức vụ</label>
                  <input
                    type="text"
                    value={partyAPosition}
                    onChange={(e) => setPartyAPosition(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Số tài khoản (tùy chọn)</label>
                  <input
                    type="text"
                    value={partyABankAccount}
                    onChange={(e) => setPartyABankAccount(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-600">Tại ngân hàng</label>
                  <input
                    type="text"
                    value={partyABankName}
                    onChange={(e) => setPartyABankName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Party B (Collapsible Company Info) */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowPartyBSection(!showPartyBSection)}
                className="w-full p-5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
              >
                <span className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  Thông tin Bên B (An Việt Solution)
                </span>
                {showPartyBSection ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>

              {showPartyBSection && (
                <div className="px-5 pb-5 space-y-3 border-t border-slate-100 pt-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600">Tên đơn vị</label>
                    <input
                      type="text"
                      value={partyBName}
                      onChange={(e) => setPartyBName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600">Địa chỉ</label>
                    <input
                      type="text"
                      value={partyBAddress}
                      onChange={(e) => setPartyBAddress(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Mã số thuế</label>
                      <input
                        type="text"
                        value={partyBTaxId}
                        onChange={(e) => setPartyBTaxId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Điện thoại</label>
                      <input
                        type="text"
                        value={partyBPhone}
                        onChange={(e) => setPartyBPhone(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Đại diện Bên B</label>
                      <input
                        type="text"
                        placeholder="Ông/Bà..."
                        value={partyBRepresentative}
                        onChange={(e) => setPartyBRepresentative(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Chức vụ</label>
                      <input
                        type="text"
                        value={partyBPosition}
                        onChange={(e) => setPartyBPosition(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Số tài khoản</label>
                      <input
                        type="text"
                        value={partyBBankAccount}
                        onChange={(e) => setPartyBBankAccount(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600">Ngân hàng</label>
                      <input
                        type="text"
                        value={partyBBankName}
                        onChange={(e) => setPartyBBankName(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Editable Clauses & Quotation Attachment Settings */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowClausesEditor(!showClausesEditor)}
                className="w-full p-5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
              >
                <span className="text-sm font-bold text-slate-800">
                  Chỉnh sửa điều khoản & Báo giá đính kèm
                </span>
                {showClausesEditor ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>

              {showClausesEditor && (
                <div className="px-5 pb-5 space-y-4 border-t border-slate-100 pt-4">
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeQuotationAttachment}
                        onChange={(e) => setIncludeQuotationAttachment(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      Đính kèm Bảng báo giá chi tiết vào hợp đồng
                    </label>
                    {includeQuotationAttachment && (
                      <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer pl-6">
                        <input
                          type="checkbox"
                          checked={pageBreakBeforeAttachment}
                          onChange={(e) => setPageBreakBeforeAttachment(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        Ngắt trang riêng cho Bảng báo giá khi in
                      </label>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs font-bold text-slate-600 uppercase">Nội dung các điều khoản</span>
                    <button
                      type="button"
                      onClick={() => setHasCustomClauses(false)}
                      className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Khôi phục mẫu chuẩn
                    </button>
                  </div>

                  <div className="space-y-3">
                    {clauses.map((clause, idx) => (
                      <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                        <input
                          type="text"
                          value={clause.title}
                          onChange={(e) => {
                            const updated = [...clauses];
                            updated[idx] = { ...updated[idx], title: e.target.value };
                            setClauses(updated);
                            setHasCustomClauses(true);
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        />
                        <textarea
                          rows={4}
                          value={clause.content}
                          onChange={(e) => {
                            const updated = [...clauses];
                            updated[idx] = { ...updated[idx], content: e.target.value };
                            setClauses(updated);
                            setHasCustomClauses(true);
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Live A4 Preview */}
          <div className="xl:col-span-7">
            <div className="mb-3 flex items-center justify-between px-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Xem trước văn bản hợp đồng & Bảng báo giá đính kèm
              </span>
              <span className="text-xs text-slate-500">
                {contractType === 'principle' ? 'Mẫu Hợp đồng Nguyên tắc' : 'Mẫu Hợp đồng In ấn'}
              </span>
            </div>
            {renderContractDocument(false)}
          </div>
        </div>
      )}

      {/* Full-Screen Print Preview Modal */}
      {isPrintModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-sm print:backdrop-blur-none flex items-center justify-center p-4 print:p-0 print:bg-white print:static print:block print-modal-container">
          <div className="bg-white w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-3xl shadow-2xl flex flex-col print:shadow-none print:max-h-none print:rounded-none print:overflow-visible print-modal-content">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center print:hidden print-modal-header">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {contractType === 'principle' ? 'Xem trước & In Hợp đồng Nguyên tắc' : 'Xem trước & In Hợp đồng in ấn'}
                </h2>
                <p className="text-xs text-slate-500">Số hợp đồng: {contractNumber}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportWord}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors flex items-center gap-1.5"
                >
                  <FileDown className="w-4 h-4 text-sky-600" />
                  Tải Word
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="bg-indigo-600 text-white px-5 py-2 rounded-xl text-sm font-bold hover:bg-indigo-700 transition-colors flex items-center gap-2"
                >
                  <Printer className="w-4 h-4" />
                  In ngay / Lưu PDF
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(false)}
                  className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                >
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
            </div>

            <div className="p-10 print:p-0 print-modal-body">{renderContractDocument(true)}</div>
          </div>
        </div>
      )}
    </div>
  );
};
