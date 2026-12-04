/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useMemo } from 'react';
import { Routes, Route, Navigate, Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence, useDragControls } from 'motion/react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { collection, onSnapshot, query, orderBy, doc, getDoc, setDoc, addDoc, Timestamp, serverTimestamp, where, limit, updateDoc, deleteDoc } from 'firebase/firestore';
import { 
  LayoutDashboard, 
  Printer, 
  FileText, 
  CreditCard, 
  History, 
  Users, 
  LogOut, 
  Plus, 
  Download,
  Calendar,
  Search, 
  Filter, 
  ChevronRight, 
  ChevronLeft, 
  AlertCircle,
  TrendingUp,
  DollarSign,
  Clock,
  CheckCircle2,
  Menu,
  X,
  User as UserIcon,
  Receipt,
  Truck,
  Trash2,
  Calculator,
  Settings,
  Copy,
  ScrollText,
  ChevronDown
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  LineChart,
  Line,
  AreaChart,
  Area
} from 'recharts';
import * as XLSX from 'xlsx';
import { format, subDays, startOfDay, endOfDay, isWithinInterval, parseISO } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import { auth, db, loginWithGoogle, logout, handleFirestoreError, OperationType } from './firebase';
import ErrorBoundary from './components/ErrorBoundary';
import { ContractsPage } from './components/ContractsPage';
import { UserRole, UserProfile, Order, ActivityLog, OrderStatus, PaymentStatus, OrderItem, SupplierOrder, SupplierOrderStatus, MaterialType, PaperType, PostProcessingType, PrintConfig, Contract } from './types';

// --- Utility ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
};

// --- Components ---

const SidebarItem = ({ to, icon: Icon, label, active, onClick }: { to?: string, icon: any, label: string, active?: boolean, onClick?: () => void }) => {
  const content = (
    <div
      className={cn(
        "flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200 group cursor-pointer",
        active 
          ? "bg-indigo-600 text-white shadow-lg shadow-indigo-200" 
          : "text-slate-600 hover:bg-slate-100 hover:text-indigo-600"
      )}
      onClick={onClick}
    >
      <Icon className={cn("w-5 h-5", active ? "text-white" : "text-slate-400 group-hover:text-indigo-600")} />
      <span className="font-medium">{label}</span>
    </div>
  );

  if (to) {
    return <Link to={to}>{content}</Link>;
  }
  return content;
};

const StatCard = ({ title, value, icon: Icon, color, trend }: { title: string, value: string, icon: any, color: string, trend?: string }) => (
  <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 hover:shadow-md transition-shadow duration-300">
    <div className="flex justify-between items-start mb-4">
      <div className={cn("p-3 rounded-xl", color)}>
        <Icon className="w-6 h-6 text-white" />
      </div>
      {trend && (
        <span className={cn(
          "text-xs font-semibold px-2 py-1 rounded-full",
          trend.startsWith('+') ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
        )}>
          {trend}
        </span>
      )}
    </div>
    <h3 className="text-slate-500 text-sm font-medium mb-1">{title}</h3>
    <p className="text-2xl font-bold text-slate-900">{value}</p>
  </div>
);

// --- Pages ---

// --- Components ---

const SummaryReport = ({ orders, users = [] }: { orders: Order[], users: UserProfile[] }) => {
  const [filter, setFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentStatus | 'all'>('all');
  const [dateRange, setDateRange] = useState({
    start: format(subDays(new Date(), 30), 'yyyy-MM-dd'),
    end: format(new Date(), 'yyyy-MM-dd')
  });

  const getCreatorName = (uid: string) => {
    const creator = users.find(u => u.uid === uid);
    return creator ? (creator.displayName || creator.email) : 'Không rõ';
  };

  const reportData = useMemo(() => {
    const rows: any[] = [];
    
    orders.forEach(order => {
      const orderCode = order.orderCode || `AVP-OLD-${order.id.slice(-4).toUpperCase()}`;
      const orderDate = order.createdAt.toDate();
      const creatorName = getCreatorName(order.createdBy);
      
      const matchesSearch = order.customerName.toLowerCase().includes(filter.toLowerCase()) || 
                           orderCode.toLowerCase().includes(filter.toLowerCase());
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
      const matchesPayment = paymentFilter === 'all' || order.paymentStatus === paymentFilter;
      
      let matchesDate = true;
      if (dateRange.start || dateRange.end) {
        const start = dateRange.start ? startOfDay(parseISO(dateRange.start)) : null;
        const end = dateRange.end ? endOfDay(parseISO(dateRange.end)) : null;
        if (start && end) matchesDate = isWithinInterval(orderDate, { start, end });
        else if (start) matchesDate = orderDate >= start;
        else if (end) matchesDate = orderDate <= end;
      }

      if (matchesSearch && matchesStatus && matchesPayment && matchesDate) {
        order.items.forEach(item => {
          rows.push({
            id: order.id,
            orderCode,
            createdAt: format(orderDate, 'dd/MM/yyyy HH:mm'),
            customerName: order.customerName,
            productName: item.name,
            unit: item.unit,
            quantity: item.quantity,
            price: item.price,
            amount: item.quantity * item.price,
            status: order.status,
            paymentStatus: order.paymentStatus,
            createdBy: creatorName,
            vatInvoiceCode: order.vatInvoiceCode || ''
          });
        });
      }
    });

    return rows;
  }, [orders, filter, statusFilter, paymentFilter, dateRange, users]);

  const exportExcel = () => {
    const wsData = reportData.map(r => ({
      'Mã Đơn': r.orderCode,
      'Ngày Tạo': r.createdAt,
      'Khách Hàng': r.customerName,
      'Sản Phẩm': r.productName,
      'ĐVT': r.unit,
      'Số Lượng': r.quantity,
      'Đơn Giá': r.price,
      'Thành Tiền': r.amount,
      'Trạng Thái': r.status === 'quote' ? 'Báo giá' : r.status === 'pending' ? 'Chờ xử lý' : r.status === 'processing' ? 'Đang in' : r.status === 'completed' ? 'Hoàn thành' : 'Đã hủy',
      'Thanh Toán': r.paymentStatus === 'paid' ? 'Đã trả' : r.paymentStatus === 'partial' ? 'Trả một phần' : 'Chưa trả',
      'Mã VAT': r.vatInvoiceCode,
      'Người Tạo': r.createdBy
    }));

    const ws = XLSX.utils.json_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Báo cáo đơn hàng");
    XLSX.writeFile(wb, `Bao_cao_don_hang_${format(new Date(), 'ddMMyyyy_HHmm')}.xlsx`);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="mt-12 bg-white p-6 rounded-2xl shadow-sm border border-slate-100 print:shadow-none print:border-none print:p-0">
      <div className="hidden print:block mb-8">
        <h1 className="text-2xl font-bold text-slate-900 border-b-2 border-slate-900 pb-2">BÁO CÁO CHI TIẾT ĐƠN HÀNG</h1>
        <p className="text-sm text-slate-500 mt-2">Ngày xuất: {format(new Date(), 'dd/MM/yyyy HH:mm')}</p>
        <p className="text-sm text-slate-500">Kỳ báo cáo: {format(parseISO(dateRange.start), 'dd/MM/yyyy')} - {format(parseISO(dateRange.end), 'dd/MM/yyyy')}</p>
      </div>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 print:hidden">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Báo cáo chi tiết đơn hàng</h2>
          <p className="text-sm text-slate-500">Xem và xuất báo cáo tổng hợp các hạng mục in ấn.</p>
        </div>
        <div className="flex items-center gap-2">
          <button 
            onClick={exportExcel}
            className="px-4 py-2 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all flex items-center gap-2 text-sm"
          >
            <Download className="w-4 h-4" /> Xuất Excel
          </button>
          <button 
            onClick={handlePrint}
            className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all flex items-center gap-2 text-sm"
          >
            <Printer className="w-4 h-4" /> In PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6 print:hidden">
        <div className="relative col-span-1 md:col-span-2">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
          <input 
            type="text" 
            placeholder="Tìm theo tên khách hoặc mã đơn..." 
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 text-sm"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <select 
          className="px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="quote">Báo giá</option>
          <option value="pending">Chờ xử lý</option>
          <option value="processing">Đang in</option>
          <option value="completed">Hoàn thành</option>
        </select>
        <select 
          className="px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 text-sm"
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value as any)}
        >
          <option value="all">Tất cả thanh toán</option>
          <option value="paid">Đã trả</option>
          <option value="partial">Trả một phần</option>
          <option value="unpaid">Chưa trả</option>
        </select>
        <div className="md:col-span-4 flex items-center gap-4 bg-slate-50 p-2 rounded-xl">
          <label className="text-xs font-bold text-slate-500 uppercase ml-2">Từ ngày:</label>
          <input 
            type="date" 
            className="text-sm bg-white border border-slate-200 rounded-lg px-2 py-1"
            value={dateRange.start}
            onChange={(e) => setDateRange({...dateRange, start: e.target.value})}
          />
          <label className="text-xs font-bold text-slate-500 uppercase">Đến ngày:</label>
          <input 
            type="date" 
            className="text-sm bg-white border border-slate-200 rounded-lg px-2 py-1"
            value={dateRange.end}
            onChange={(e) => setDateRange({...dateRange, end: e.target.value})}
          />
        </div>
      </div>

      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full text-left text-[10px] border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 print:bg-slate-100">
              <th className="px-2 py-3 font-bold uppercase text-slate-500">Mã Đơn</th>
              <th className="px-2 py-3 font-bold uppercase text-slate-500">Ngày</th>
              <th className="px-2 py-3 font-bold uppercase text-slate-500">Khách Hàng</th>
              <th className="px-2 py-3 font-bold uppercase text-slate-500">Sản Phẩm</th>
              <th className="px-2 py-3 font-bold uppercase text-slate-500">ĐVT</th>
              <th className="px-2 py-3 font-bold uppercase text-slate-500 text-center">SL</th>
              <th className="px-2 py-3 font-bold uppercase text-slate-500 text-right">Đơn Giá</th>
              <th className="px-2 py-3 font-bold uppercase text-slate-500 text-right">Thành Tiền</th>
              <th className="px-2 py-3 font-bold uppercase text-slate-500">T.Toán</th>
              <th className="px-2 py-3 font-bold uppercase text-slate-500">Trạng Thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 print:divide-slate-200">
            {reportData.map((row, i) => (
              <tr key={i} className="hover:bg-slate-50 print:hover:bg-transparent">
                <td className="px-2 py-2 font-mono text-indigo-600 font-bold">{row.orderCode}</td>
                <td className="px-2 py-2 text-slate-500 whitespace-nowrap">{row.createdAt.split(' ')[0]}</td>
                <td className="px-2 py-2 font-bold text-slate-900">{row.customerName}</td>
                <td className="px-2 py-2 text-slate-700">{row.productName}</td>
                <td className="px-2 py-2 text-center text-slate-600">{row.unit}</td>
                <td className="px-2 py-2 text-center font-bold">{row.quantity}</td>
                <td className="px-2 py-2 text-right">{formatCurrency(row.price)}</td>
                <td className="px-2 py-2 text-right font-bold text-slate-900">{formatCurrency(row.amount)}</td>
                <td className="px-2 py-2 whitespace-nowrap">
                  <span className={cn(
                    "text-[8px] font-bold px-1.5 py-0.5 rounded-full outline outline-1",
                    row.paymentStatus === 'paid' ? "outline-emerald-200 text-emerald-600" :
                    row.paymentStatus === 'partial' ? "outline-amber-200 text-amber-600" : "outline-rose-200 text-rose-600"
                  )}>
                    {row.paymentStatus === 'paid' ? 'Đã trả' : 
                     row.paymentStatus === 'partial' ? 'Cọc/Một phần' : 'Chưa trả'}
                  </span>
                </td>
                <td className="px-2 py-2">
                  <span className={cn(
                    "text-[8px] font-bold px-1.5 py-0.5 rounded-full",
                    row.status === 'completed' ? "bg-emerald-50 text-emerald-600" :
                    row.status === 'processing' ? "bg-indigo-50 text-indigo-600" :
                    row.status === 'quote' ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-600"
                  )}>
                    {row.status === 'quote' ? 'Báo giá' :
                     row.status === 'pending' ? 'Chờ xử lý' : 
                     row.status === 'processing' ? 'Đang in' : 
                     row.status === 'completed' ? 'Hoàn thành' : 'Đã hủy'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 font-bold whitespace-nowrap">
              <td colSpan={7} className="px-2 py-3 text-right text-slate-600">TỔNG CỘNG:</td>
              <td className="px-2 py-3 text-right text-indigo-600 text-xs">
                {formatCurrency(reportData.reduce((sum, r) => sum + r.amount, 0))}
              </td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

const Dashboard = ({ orders, supplierOrders, userRole, users = [] }: { orders: Order[], supplierOrders: SupplierOrder[], userRole?: string, users?: UserProfile[] }) => {
  const [dateRange, setDateRange] = useState({
    start: format(subDays(new Date(), 30), 'yyyy-MM-dd'),
    end: format(new Date(), 'yyyy-MM-dd')
  });

  const stats = useMemo(() => {
    const start = startOfDay(parseISO(dateRange.start));
    const end = endOfDay(parseISO(dateRange.end));

    // Orders created in the period
    const periodOrders = orders.filter(o => {
      const date = o.createdAt.toDate();
      return isWithinInterval(date, { start, end });
    });

    // Supplier orders created in the period
    const periodSupplierOrders = supplierOrders.filter(o => {
      const date = o.createdAt.toDate();
      return isWithinInterval(date, { start, end });
    });

    // Revenue is based on paidAt date (fallback to createdAt for legacy data)
    const revenueOrders = orders.filter(o => {
      if (o.paymentStatus !== 'paid') return false;
      const date = (o.paidAt || o.createdAt).toDate();
      return isWithinInterval(date, { start, end });
    });
    const totalRevenue = revenueOrders.reduce((sum, o) => sum + o.totalAmount, 0);

    // Expenses are based on paidAt date (fallback to createdAt for legacy data)
    const expenseOrders = supplierOrders.filter(o => {
      if (o.paymentStatus !== 'paid') return false;
      const date = (o.paidAt || o.createdAt).toDate();
      return isWithinInterval(date, { start, end });
    });
    const totalExpenses = expenseOrders.reduce((sum, o) => sum + o.totalAmount, 0);

    // Other stats based on orders created in the period
    const totalPaid = periodOrders.reduce((sum, o) => sum + o.paidAmount, 0);
    const totalDebt = periodOrders.reduce((sum, o) => sum + o.debtAmount, 0);
    const totalExpensePaid = periodSupplierOrders.reduce((sum, o) => sum + o.paidAmount, 0);
    const totalExpenseDebt = periodSupplierOrders.reduce((sum, o) => sum + o.debtAmount, 0);

    // Pending and Quote orders based on createdAt
    const pendingOrders = periodOrders.filter(o => o.status === 'pending').length;
    const quoteOrders = periodOrders.filter(o => o.status === 'quote').length;

    // Chart data based on filtered range
    const diffDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    
    // Limit chart to max 31 points for performance/readability
    const step = Math.max(1, Math.ceil(diffDays / 31));
    
    const chartData = [];
    for (let i = 0; i <= diffDays; i += step) {
      const date = subDays(end, diffDays - i);
      const dateStr = format(date, 'dd/MM');
      const dayStart = startOfDay(date);
      const dayEnd = endOfDay(date);
      
      const dayRevenue = orders.filter(o => {
        if (o.paymentStatus !== 'paid') return false;
        const date = (o.paidAt || o.createdAt).toDate();
        return isWithinInterval(date, { start: dayStart, end: dayEnd });
      }).reduce((sum, o) => sum + o.totalAmount, 0);

      const dayExpenses = supplierOrders.filter(o => {
        if (o.paymentStatus !== 'paid') return false;
        const date = (o.paidAt || o.createdAt).toDate();
        return isWithinInterval(date, { start: dayStart, end: dayEnd });
      }).reduce((sum, o) => sum + o.totalAmount, 0);

      const dayCount = orders.filter(o => {
        const orderDate = o.createdAt.toDate();
        return isWithinInterval(orderDate, { start: dayStart, end: dayEnd });
      }).length;

      chartData.push({
        name: dateStr,
        revenue: dayRevenue,
        expenses: dayExpenses,
        count: dayCount
      });
    }

    return { totalRevenue, totalPaid, totalDebt, totalExpenses, totalExpensePaid, totalExpenseDebt, pendingOrders, quoteOrders, chartData };
  }, [orders, supplierOrders, dateRange]);

  const getCreatorName = (uid: string) => {
    const creator = users.find(u => u.uid === uid);
    return creator ? (creator.displayName || creator.email) : 'Không rõ';
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 print:hidden">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Tổng quan</h1>
          <p className="text-slate-500">Chào mừng bạn trở lại hệ thống quản lý in ấn.</p>
        </div>
        <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3 bg-white p-3 rounded-2xl shadow-sm border border-slate-100">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <input 
              type="date" 
              className="text-sm border-none bg-slate-50 rounded-lg px-2 py-1 focus:ring-2 focus:ring-indigo-500"
              value={dateRange.start}
              onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
            />
            <span className="text-slate-400 text-xs">đến</span>
            <input 
              type="date" 
              className="text-sm border-none bg-slate-50 rounded-lg px-2 py-1 focus:ring-2 focus:ring-indigo-500"
              value={dateRange.end}
              onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
            />
          </div>
          <div className="h-8 w-px bg-slate-100 hidden sm:block mx-2" />
          <div className="text-right">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Hôm nay</p>
            <p className="text-sm font-bold text-slate-700">{format(new Date(), 'dd/MM/yyyy')}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 print:hidden">
        <StatCard title="Doanh thu" value={formatCurrency(stats.totalRevenue)} icon={DollarSign} color="bg-indigo-500" />
        <StatCard title="Chi phí" value={formatCurrency(stats.totalExpenses)} icon={Truck} color="bg-rose-500" />
        <StatCard title="Lợi nhuận" value={formatCurrency(stats.totalRevenue - stats.totalExpenses)} icon={TrendingUp} color="bg-emerald-500" />
        <StatCard title="Báo giá" value={stats.quoteOrders.toString()} icon={FileText} color="bg-slate-500" />
        <StatCard title="Chờ xử lý" value={stats.pendingOrders.toString()} icon={Clock} color="bg-amber-500" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 print:hidden">
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <h2 className="text-lg font-bold text-slate-900 mb-6">Biểu đồ thu chi</h2>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <BarChart data={stats.chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} tickFormatter={(v) => `${v/1000000}M`} />
                <Tooltip 
                  cursor={{fill: '#f8fafc'}}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  formatter={(v: number, name: string) => [formatCurrency(v), name === 'revenue' ? 'Doanh thu' : 'Chi phí']}
                />
                <Bar dataKey="revenue" fill="#6366f1" radius={[4, 4, 0, 0]} name="revenue" />
                <Bar dataKey="expenses" fill="#f43f5e" radius={[4, 4, 0, 0]} name="expenses" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <h2 className="text-lg font-bold text-slate-900 mb-6">Đơn hàng gần đây</h2>
          <div className="space-y-4">
            {orders.slice(0, 5).map(order => (
              <div key={order.id} className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "w-10 h-10 rounded-full flex items-center justify-center",
                    order.status === 'completed' ? "bg-emerald-100 text-emerald-600" : "bg-indigo-100 text-indigo-600"
                  )}>
                    <Printer className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">{order.customerName}</p>
                    <div className="flex items-center gap-2">
                      <p className="text-[10px] text-indigo-600 font-mono font-bold">{order.orderCode || `AVP-OLD-${order.id.slice(-4).toUpperCase()}`}</p>
                      <p className="text-xs text-slate-500">{format(order.createdAt.toDate(), 'HH:mm dd/MM')}</p>
                      <span className="text-[10px] text-indigo-500 font-medium">• {getCreatorName(order.createdBy)}</span>
                    </div>
                  </div>
                </div>
                <p className="text-sm font-semibold text-slate-900">{formatCurrency(order.totalAmount)}</p>
              </div>
            ))}
          </div>
          <Link to="/orders" className="block text-center mt-6 text-sm font-medium text-indigo-600 hover:text-indigo-700">
            Xem tất cả đơn hàng
          </Link>
        </div>
      </div>

      {userRole === 'admin' && (
        <SummaryReport orders={orders} users={users} />
      )}
    </div>
  );
};

const PrintModal = ({ order, type, onClose, printConfig }: { order: Order, type: 'quote' | 'delivery' | 'payment_request', onClose: () => void, printConfig?: PrintConfig }) => {
  const [itemNotes, setItemNotes] = useState<string[]>(order.items.map(() => ''));
  const [printDate, setPrintDate] = useState<Date>(new Date());
  const [editableTitle, setEditableTitle] = useState(type === 'quote' ? 'BÁO GIÁ' : type === 'delivery' ? 'PHIẾU GIAO HÀNG' : 'PHIẾU ĐỀ NGHỊ THANH TOÁN');
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [vatInvoiceCode, setVatInvoiceCode] = useState(order.vatInvoiceCode || '');
  const [vatInvoiceDate, setVatInvoiceDate] = useState(order.vatInvoiceDate || '');

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 print:p-0 print:bg-white print:static print:block print-modal-container">
      <div className="bg-white w-full max-w-6xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl flex flex-col print:shadow-none print:max-h-none print:rounded-none print:overflow-visible print-modal-content">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center print:hidden print-modal-header">
          <h2 className="text-xl font-bold text-slate-900">
            {type === 'quote' ? 'Xem trước Báo giá' : type === 'delivery' ? 'Xem trước Phiếu giao hàng' : 'Xem trước Phiếu Đề Nghị Thanh Toán'}
          </h2>
          <div className="flex gap-3">
            <button 
              onClick={handlePrint}
              className="bg-indigo-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-indigo-700 transition-all flex items-center gap-2"
            >
              <Printer className="w-5 h-5" /> In ngay
            </button>
            <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
              <X className="w-6 h-6 text-slate-400" />
            </button>
          </div>
        </div>
        
        <div className="p-12 print:p-0 print-modal-body">
          <div className="max-w-[1000px] mx-auto bg-white print:max-w-none print:w-full">
            <div className="flex justify-between items-start mb-10 border-b-2 border-orange-500 pb-8">
              <div className="flex items-center">
                <div className="flex-1">
                  <h2 className="text-xl font-black text-slate-900 uppercase leading-tight">Công ty TNHH TM-DV-SX An Việt Solution</h2>
                  <div className="text-sm text-slate-800 space-y-1 mt-1 font-medium">
                    <p>Xưởng in: 103A Quách Đình Bảo, P.Phú Thạnh, TP.HCM</p>
                    <p>Email: anviet.inan@gmail.com</p>
                  </div>
                </div>
              </div>
              <div className="text-right flex-shrink-0 ml-6">
                {isEditingTitle ? (
                  <input
                    autoFocus
                    type="text"
                    value={editableTitle}
                    onChange={(e) => setEditableTitle(e.target.value)}
                    onBlur={() => setIsEditingTitle(false)}
                    onKeyDown={(e) => e.key === 'Enter' && setIsEditingTitle(false)}
                    className="text-2xl font-black text-orange-500 uppercase mb-2 whitespace-nowrap text-right bg-orange-50 border-none focus:ring-0 w-full p-0"
                  />
                ) : (
                  <h1 
                    onClick={() => setIsEditingTitle(true)}
                    className="text-2xl font-black text-orange-500 uppercase mb-2 whitespace-nowrap cursor-pointer hover:bg-orange-50 transition-colors px-1 -mx-1 rounded"
                  >
                    {editableTitle}
                  </h1>
                )}
                <p className="text-slate-900 font-mono font-bold">{order.orderCode || `AVP-OLD-${order.id.slice(-4).toUpperCase()}`}</p>
                <div className="space-y-1">
                  <p className="text-slate-700 text-sm mt-1 font-bold whitespace-nowrap">Ngày: {format(printDate, 'dd/MM/yyyy')}</p>
                  {/* Date Selector - Hidden in print */}
                  <div className="flex items-center gap-2 mt-2 print:hidden justify-end">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Đổi ngày:</span>
                    <input 
                      type="date" 
                      value={format(printDate, 'yyyy-MM-dd')}
                      onChange={(e) => setPrintDate(new Date(e.target.value))}
                      className="text-[11px] font-bold bg-slate-50 border-slate-200 rounded-lg focus:ring-indigo-500 focus:border-indigo-500 p-1 cursor-pointer hover:bg-slate-100 transition-colors"
                    />
                  </div>
                </div>
              </div>
            </div>

            {type !== 'payment_request' && (
              <div className="mb-10 space-y-1 text-slate-900">
                <p className="text-lg"><span className="font-medium">Khách hàng:</span> <span className="font-black">{order.customerName}{type === 'delivery' && order.customerPhone ? ` - SĐT: ${order.customerPhone}` : ''}</span></p>
                {order.customerAddress && <p className="text-lg"><span className="font-medium">Địa chỉ:</span> <span className="font-bold">{order.customerAddress}</span></p>}
                {order.customerTaxId && <p className="text-lg"><span className="font-medium">MST:</span> <span className="font-bold">{order.customerTaxId}</span></p>}
                {type === 'delivery' && (
                  <>
                    {(vatInvoiceCode || vatInvoiceDate) && (
                      <p className="text-lg">
                        {vatInvoiceCode && (
                          <span>
                            <span className="font-medium">Số hóa đơn VAT:</span> <span className="font-bold">{vatInvoiceCode}</span>
                          </span>
                        )}
                        {vatInvoiceDate && (
                          <span className={vatInvoiceCode ? "ml-8" : ""}>
                            <span className="font-medium">Ngày xuất hóa đơn:</span>{' '}
                            <span className="font-bold">
                              {(() => {
                                try {
                                  if (/^\d{4}-\d{2}-\d{2}$/.test(vatInvoiceDate)) {
                                    const [y, m, d] = vatInvoiceDate.split('-');
                                    return `${d}/${m}/${y}`;
                                  }
                                  return vatInvoiceDate;
                                } catch {
                                  return vatInvoiceDate;
                                }
                              })()}
                            </span>
                          </span>
                        )}
                      </p>
                    )}

                    {/* Section to input vatInvoiceCode & vatInvoiceDate - Hidden during print */}
                    <div className="mt-3 p-4 bg-slate-50 border border-slate-200 rounded-2xl print:hidden max-w-md space-y-3">
                      <div className="space-y-1">
                        <label className="block text-xs font-bold text-slate-700">Mã hóa đơn VAT</label>
                        <input 
                          type="text" 
                          value={vatInvoiceCode} 
                          onChange={(e) => setVatInvoiceCode(e.target.value)}
                          placeholder="Nhập mã hóa đơn VAT..."
                          className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-bold font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between items-center">
                          <label className="block text-xs font-bold text-slate-700">Ngày xuất hóa đơn VAT</label>
                          <div className="flex items-center gap-2">
                            <button 
                              type="button" 
                              onClick={() => setVatInvoiceDate(format(new Date(), 'yyyy-MM-dd'))}
                              className="text-[11px] font-bold text-indigo-600 hover:underline"
                            >
                              Hôm nay
                            </button>
                            {vatInvoiceDate && (
                              <>
                                <span className="text-slate-300 text-xs">|</span>
                                <button 
                                  type="button" 
                                  onClick={() => setVatInvoiceDate('')}
                                  className="text-[11px] font-bold text-rose-500 hover:underline"
                                >
                                  Xóa ngày
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        <input 
                          type="date" 
                          value={vatInvoiceDate} 
                          onChange={(e) => setVatInvoiceDate(e.target.value)}
                          className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-bold focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {type === 'payment_request' ? (
              <div className="py-10 space-y-6 text-slate-900">
                <div className="text-lg space-y-1">
                  <p><span className="font-medium">Kính gửi Quý khách hàng:</span> <span className="font-black">{order.customerName}</span></p>
                  <p><span className="font-medium">Mã số thuế:</span> <span className="font-bold">{order.customerTaxId || '---'}</span></p>
                  <p><span className="font-medium">Địa chỉ:</span> <span className="font-bold">{order.customerAddress || '---'}</span></p>
                </div>
                <p className="text-lg">
                  Căn cứ theo đơn đặt hàng <span className="font-black underline">{order.orderCode || `AVP-OLD-${order.id.slice(-4).toUpperCase()}`}</span> đã hoàn tất, đơn hàng được bàn giao đủ số lượng cùng các chứng từ đi kèm.
                </p>
                <p className="text-lg">
                  Kính đề nghị Quý khách hàng thanh toán số tiền công nợ: <span className="font-black">{formatCurrency(order.debtAmount)}</span> theo thông tin như sau:
                </p>
                
                <div className="mt-8 space-y-3">
                  <p className="text-xs font-black text-slate-500 uppercase tracking-widest mb-4">Thông tin thanh toán:</p>
                  <div className="grid grid-cols-1 gap-2 text-lg">
                    <p><span className="font-medium text-slate-500">Ngân hàng:</span> <span className="font-black">{printConfig?.bankName || 'TMCP Tiên Phong (TP Bank)'}</span></p>
                    <p><span className="font-medium text-slate-500">Chủ tài khoản:</span> <span className="font-black">{printConfig?.bankAccountName || 'Công ty TNHH TM-DV-SX An Việt Solution'}</span></p>
                    <p><span className="font-medium text-slate-500">Số tài khoản:</span> <span className="font-black font-mono">{printConfig?.bankAccountNumber || '90317874102'}</span></p>
                    <p className="mt-4 pt-4 border-t border-slate-200">
                      <span className="font-medium text-slate-500">Nội dung:</span> <span className="font-black">Thanh toán đơn hàng {order.orderCode || order.id.slice(-4).toUpperCase()}</span>
                    </p>
                  </div>
                </div>
                
                <p className="text-lg font-medium italic mt-10">Xin trân trọng cảm ơn !</p>
              </div>
            ) : (
              <>
                <table className="w-full mb-10">
                  <thead>
                    <tr className="border-b-2 border-slate-900">
                      <th className="py-4 text-center text-sm font-black uppercase w-[5%]">STT</th>
                      <th className={cn("py-4 text-left text-sm font-black uppercase", type === 'delivery' ? "w-[35%]" : "w-[35%]")}>Hạng mục</th>
                      <th className={cn("py-4 text-center text-sm font-black uppercase", type === 'delivery' ? "w-[15%]" : "w-[10%]")}>ĐVT</th>
                      <th className={cn("py-4 text-center text-sm font-black uppercase", type === 'delivery' ? "w-[15%]" : "w-[10%]")}>SL</th>
                      {type === 'quote' ? (
                        <>
                          <th className="py-4 text-right text-sm font-black uppercase w-[20%]">Đơn giá</th>
                          <th className="py-4 text-right text-sm font-black uppercase w-[20%]">Thành tiền</th>
                        </>
                      ) : (
                        <th className="py-4 text-right text-sm font-black uppercase w-[30%]">Ghi chú</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {order.items.map((item, i) => (
                      <tr key={i}>
                        <td className="py-4 text-center text-slate-900 font-bold">{i + 1}</td>
                        <td className="py-4">
                          <p className="font-black text-slate-900">{item.name}</p>
                          {type === 'quote' && <p className="text-xs text-slate-700 mt-1 italic font-bold">{item.printingInfo}</p>}
                        </td>
                        <td className="py-4 text-center text-slate-900 font-bold">{item.unit || 'Cái'}</td>
                        <td className="py-4 text-center text-slate-900 font-bold">{item.quantity}</td>
                        {type === 'quote' ? (
                          <>
                            <td className="py-4 text-right text-slate-900 font-bold">{formatCurrency(item.price)}</td>
                            <td className="py-4 text-right font-black text-slate-900">{formatCurrency(item.quantity * item.price)}</td>
                          </>
                        ) : (
                          <td className="py-4 text-right text-slate-900 italic text-xs font-bold">
                            <textarea 
                              className="w-full bg-transparent border-none focus:ring-0 resize-none text-right p-0 font-bold italic placeholder:text-slate-300 print:hidden"
                              rows={Math.max(1, itemNotes[i].split('\n').length)}
                              placeholder="Nhập ghi chú..."
                              value={itemNotes[i]}
                              onChange={(e) => {
                                const newNotes = [...itemNotes];
                                newNotes[i] = e.target.value;
                                setItemNotes(newNotes);
                              }}
                            />
                            <div className="hidden print:block text-right whitespace-pre-wrap break-words leading-relaxed">
                              {itemNotes[i]}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>

                {type === 'quote' && (
                  <div className="flex flex-col items-end mb-12">
                    {order.vatRate === 0 && (
                      <p className="text-sm font-bold text-slate-600 mb-4 italic">* Đơn giá trên chưa bao gồm thuế VAT</p>
                    )}
                    <div className="w-80 space-y-3 text-right">
                      <div className="flex justify-between text-slate-900 font-bold">
                        <span>Tạm tính:</span>
                        <span>{formatCurrency(order.subTotal)}</span>
                      </div>
                      <div className="flex justify-between text-slate-900 font-bold">
                        <span>Thuế VAT ({order.vatRate}%):</span>
                        <span>{formatCurrency(order.vatAmount)}</span>
                      </div>
                      <div className="flex justify-between pt-3 border-t-2 border-slate-900 text-lg font-black text-slate-900">
                        <span>TỔNG CỘNG:</span>
                        <span>{formatCurrency(order.totalAmount)}</span>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {type === 'delivery' ? (
              <div className="grid grid-cols-2 gap-12 pt-12 border-t border-slate-100">
                <div className="text-center">
                  <p className="font-bold text-slate-900 mb-20">Người nhận hàng</p>
                </div>
                <div className="text-center">
                  <p className="font-bold text-slate-900 mb-20">Người lập phiếu</p>
                </div>
              </div>
            ) : null}
            
            <div className="mt-20 text-center text-[10px] text-slate-600 uppercase tracking-widest font-black">
              Cảm ơn quý khách đã tin tưởng sử dụng dịch vụ của chúng tôi!
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const OrderList = ({ orders, onEdit, onDelete, title = 'Quản lý đơn hàng', userRole, users = [], onPrint }: { orders: Order[], onEdit: (o: Order) => void, onDelete?: (id: string) => void, title?: string, userRole?: string, users?: UserProfile[], onPrint: (order: Order, type: 'quote' | 'delivery' | 'payment_request') => void }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [hoveredOrder, setHoveredOrder] = useState<Order | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [currentPage, setCurrentPage] = useState(1);
  
  const filter = searchParams.get('q') || '';
  const [localFilter, setLocalFilter] = useState(filter);

  // Synchronize local filter state when searchParams.get('q') changes externally (like clear button)
  useEffect(() => {
    setLocalFilter(filter);
  }, [filter]);

  const statusFilterRaw = searchParams.get('status') || '';
  const selectedStatuses = statusFilterRaw ? statusFilterRaw.split(',') : [];
  
  const paymentFilterRaw = searchParams.get('payment') || '';
  const selectedPayments = paymentFilterRaw ? paymentFilterRaw.split(',') : [];
  
  const creatorFilterRaw = searchParams.get('creator') || '';
  const selectedCreators = creatorFilterRaw ? creatorFilterRaw.split(',') : [];

  const dateRange = {
    start: searchParams.get('start') || '',
    end: searchParams.get('end') || ''
  };

  const STATUS_OPTIONS: { id: OrderStatus, label: string, color: string }[] = [
    { id: 'quote', label: 'Báo giá', color: 'bg-slate-400' },
    { id: 'pending', label: 'Chờ xử lý', color: 'bg-amber-400' },
    { id: 'processing', label: 'Đang in', color: 'bg-indigo-400' },
    { id: 'completed', label: 'Hoàn thành', color: 'bg-emerald-400' },
    { id: 'cancelled', label: 'Đã hủy', color: 'bg-rose-400' },
  ];

  const PAYMENT_OPTIONS: { id: PaymentStatus, label: string, color: string }[] = [
    { id: 'unpaid', label: 'Chưa trả', color: 'bg-rose-500' },
    { id: 'partial', label: 'Cọc/Một phần', color: 'bg-amber-500' },
    { id: 'paid', label: 'Đã trả', color: 'bg-emerald-500' },
  ];

  const updateParams = (updates: Record<string, string | null>) => {
    setSearchParams(prev => {
      Object.entries(updates).forEach(([key, value]) => {
        if (value && value !== 'all') {
          prev.set(key, value);
        } else {
          prev.delete(key);
        }
      });
      return prev;
    }, { replace: true });
  };

  const toggleStatus = (status: string) => {
    let newSelected: string[];
    if (selectedStatuses.includes(status)) {
      newSelected = selectedStatuses.filter(s => s !== status);
    } else {
      newSelected = [...selectedStatuses, status];
    }
    updateParams({ status: newSelected.length > 0 ? newSelected.join(',') : null });
  };

  const togglePayment = (payment: string) => {
    let newSelected: string[];
    if (selectedPayments.includes(payment)) {
      newSelected = selectedPayments.filter(p => p !== payment);
    } else {
      newSelected = [...selectedPayments, payment];
    }
    updateParams({ payment: newSelected.length > 0 ? newSelected.join(',') : null });
  };

  const toggleCreator = (uid: string) => {
    let newSelected: string[];
    if (selectedCreators.includes(uid)) {
      newSelected = selectedCreators.filter(c => c !== uid);
    } else {
      newSelected = [...selectedCreators, uid];
    }
    updateParams({ creator: newSelected.length > 0 ? newSelected.join(',') : null });
  };

  const setFilter = (val: string) => updateParams({ q: val });
  const setDateRange = (range: { start: string, end: string }) => updateParams({ start: range.start, end: range.end });

  // Debounced effect to update search URL param
  useEffect(() => {
    const timer = setTimeout(() => {
      if (localFilter !== filter) {
        setFilter(localFilter);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [localFilter, filter]);

  const getCreatorName = (uid: string) => {
    const creator = users.find(u => u.uid === uid);
    return creator ? (creator.displayName || creator.email) : 'Không rõ';
  };

  const filteredOrders = orders.filter(o => {
    const orderCode = o.orderCode || `AVP-OLD-${o.id.slice(-4).toUpperCase()}`;
    const matchesSearch = o.customerName.toLowerCase().includes(filter.toLowerCase()) || 
                         orderCode.toLowerCase().includes(filter.toLowerCase()) ||
                         o.vatInvoiceCode.toLowerCase().includes(filter.toLowerCase());
    const matchesStatus = selectedStatuses.length === 0 || selectedStatuses.includes(o.status);
    const matchesPayment = selectedPayments.length === 0 || selectedPayments.includes(o.paymentStatus);
    const matchesCreator = selectedCreators.length === 0 || selectedCreators.includes(o.createdBy);
    
    let matchesDate = true;
    if (dateRange.start || dateRange.end) {
      const orderDate = o.createdAt.toDate();
      const start = dateRange.start ? startOfDay(parseISO(dateRange.start)) : null;
      const end = dateRange.end ? endOfDay(parseISO(dateRange.end)) : null;
      
      if (start && end) {
        matchesDate = isWithinInterval(orderDate, { start, end });
      } else if (start) {
        matchesDate = orderDate >= start;
      } else if (end) {
        matchesDate = orderDate <= end;
      }
    }

    return matchesSearch && matchesStatus && matchesPayment && matchesCreator && matchesDate;
  });

  const totalDebt = useMemo(() => {
    return filteredOrders.reduce((sum, order) => sum + (order.debtAmount || 0), 0);
  }, [filteredOrders]);

  const incompleteOrdersCount = orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled').length;

  // Reset page relative to filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [filter, statusFilterRaw, paymentFilterRaw, creatorFilterRaw, dateRange.start, dateRange.end]);

  const totalPages = Math.ceil(filteredOrders.length / 10);
  const paginatedOrders = useMemo(() => {
    const startIdx = (currentPage - 1) * 10;
    return filteredOrders.slice(startIdx, startIdx + 10);
  }, [filteredOrders, currentPage]);

  const pageNumbers = useMemo(() => {
    const pages: (number | string)[] = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 3) {
        pages.push(1, 2, 3, 4, '...', totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages);
      }
    }
    return pages;
  }, [currentPage, totalPages]);

  const exportOrders = () => {
    const wsData = filteredOrders.map(o => ({
      'Mã Đơn': o.orderCode || `AVP-OLD-${o.id.slice(-4).toUpperCase()}`,
      'Ngày Tạo': format(o.createdAt.toDate(), 'dd/MM/yyyy HH:mm'),
      'Khách Hàng': o.customerName,
      'SĐT': o.customerPhone,
      'Mã VAT': o.vatInvoiceCode || '',
      'Số Sản Phẩm': o.items.length,
      'Tổng Tiền': o.totalAmount,
      'Đã Trả': o.paidAmount,
      'Còn Nợ': o.debtAmount,
      'Trạng Thái': o.status,
      'Người Tạo': getCreatorName(o.createdBy)
    }));

    const ws = XLSX.utils.json_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Danh sách đơn hàng");
    XLSX.writeFile(wb, `Danh_sach_don_hang_${format(new Date(), 'ddMMyyyy_HHmm')}.xlsx`);
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {userRole !== 'production' && (
          <Link to="/orders/new" className="bg-indigo-600 text-white px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-indigo-700 transition-all shadow-md shadow-indigo-100 active:scale-95">
            <Plus className="w-5 h-5" />
            Tạo đơn mới
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        {/* Cột trái: Bảng đơn hàng */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="overflow-x-auto custom-scrollbar">
              <table className="min-w-[1100px] w-full text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Khách hàng</th>
                    {userRole !== 'production' && (
                      <>
                        <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Mã VAT</th>
                        <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Tổng tiền</th>
                      </>
                    )}
                    <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Trạng thái</th>
                    {userRole !== 'production' && (
                      <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Thanh toán</th>
                    )}
                    <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Người tạo</th>
                    <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Ngày tạo</th>
                    <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right pr-6">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedOrders.map(order => (
                    <tr 
                      key={order.id} 
                      className="hover:bg-slate-50 transition-colors group cursor-default"
                      onMouseEnter={(e) => {
                        setHoveredOrder(order);
                        setMousePos({ x: e.clientX, y: e.clientY });
                      }}
                      onMouseMove={(e) => {
                        setMousePos({ x: e.clientX, y: e.clientY });
                      }}
                      onMouseLeave={() => setHoveredOrder(null)}
                    >
                      <td className="px-5 py-4 min-w-[245px]">
                        <p className="font-bold text-slate-900 whitespace-nowrap truncate max-w-[280px] text-sm" title={order.customerName}>{order.customerName}</p>
                        <p className="text-[11px] text-indigo-600 font-mono font-bold mt-1.5 whitespace-nowrap opacity-70">{order.orderCode || `AVP-OLD-${order.id.slice(-4).toUpperCase()}`}</p>
                      </td>
                      {userRole !== 'production' && (
                        <>
                          <td className="px-5 py-4 text-sm text-slate-600 font-mono whitespace-nowrap">{order.vatInvoiceCode || '-'}</td>
                          <td className="px-5 py-4 font-bold text-slate-900 whitespace-nowrap">{formatCurrency(order.totalAmount)}</td>
                        </>
                      )}
                      <td className="px-5 py-4">
                        <span className={cn(
                          "text-xs font-bold px-2 py-1 rounded-full whitespace-nowrap",
                          order.status === 'completed' ? "bg-emerald-50 text-emerald-600" :
                          order.status === 'processing' ? "bg-indigo-50 text-indigo-600" :
                          order.status === 'cancelled' ? "bg-rose-50 text-rose-600" : 
                          order.status === 'quote' ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-600"
                        )}>
                          {order.status === 'quote' ? 'Báo giá' :
                           order.status === 'pending' ? 'Chờ xử lý' : 
                           order.status === 'processing' ? 'Đang in' : 
                           order.status === 'completed' ? 'Hoàn thành' : 'Đã hủy'}
                        </span>
                      </td>
                      {userRole !== 'production' && (
                        <td className="px-5 py-4">
                          <span className={cn(
                            "text-xs font-bold px-2 py-1 rounded-full whitespace-nowrap",
                            order.paymentStatus === 'paid' ? "bg-emerald-50 text-emerald-600" :
                            order.paymentStatus === 'partial' ? "bg-amber-50 text-amber-600" : "bg-rose-50 text-rose-600"
                          )}>
                            {order.paymentStatus === 'paid' ? 'Đã trả' : 
                             order.paymentStatus === 'partial' ? 'Trả một phần' : 'Chưa trả'}
                          </span>
                        </td>
                      )}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center border border-slate-200">
                            <UserIcon className="w-3 h-3 text-slate-400" />
                          </div>
                          <span className="text-xs text-slate-600 font-medium truncate max-w-[120px]" title={getCreatorName(order.createdBy)}>
                            {getCreatorName(order.createdBy)}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-500">{format(order.createdAt.toDate(), 'dd/MM/yyyy')}</td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                           {userRole !== 'production' && (
                            <>
                              <button 
                                onClick={() => onPrint(order, 'quote')}
                                title="In báo giá"
                                className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                              >
                                <Receipt className="w-4 h-4" />
                              </button>
                              <button 
                                onClick={() => onPrint(order, 'delivery')}
                                title="Phiếu giao hàng"
                                className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all"
                              >
                                <Truck className="w-4 h-4" />
                              </button>
                              <button 
                                onClick={() => onPrint(order, 'payment_request')}
                                title="Đề nghị thanh toán"
                                className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-all"
                              >
                                <CreditCard className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button 
                            onClick={() => onEdit(order)}
                            className="text-indigo-600 hover:text-indigo-800 font-medium text-sm transition-colors px-3 py-1 hover:bg-indigo-50 rounded-lg"
                          >
                            Chi tiết
                          </button>
                          {userRole === 'admin' && onDelete && (
                            <button 
                              onClick={() => {
                                if (window.confirm('Bạn có chắc chắn muốn xóa đơn hàng này?')) {
                                  onDelete(order.id);
                                }
                              }}
                              title="Xóa đơn hàng"
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Cột phải: Bộ lọc & Tìm kiếm (Sticky Sidebar) */}
        <div className="lg:col-span-1 lg:sticky lg:top-4 z-10 space-y-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col gap-5">
            {/* Tiêu đề & Nút Reset bộ lọc */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-500" />
                <h3 className="font-bold text-slate-900 text-sm tracking-tight">Bộ lọc & Tìm kiếm</h3>
              </div>
              {(dateRange.start || dateRange.end || selectedStatuses.length > 0 || selectedPayments.length > 0 || selectedCreators.length > 0 || filter) && (
                <button 
                  onClick={() => {
                    setFilter('');
                    setDateRange({ start: '', end: '' });
                    updateParams({ status: null, payment: null, creator: null });
                  }} 
                  className="text-[10px] text-rose-500 font-extrabold hover:underline uppercase tracking-wider"
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>

            {/* Ô nhập tìm kiếm nhanh */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Tìm kiếm nhanh</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                <input 
                  type="text" 
                  placeholder="Tên khách, mã đơn..." 
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 transition-all font-bold text-sm text-slate-700"
                  value={localFilter}
                  onChange={(e) => setLocalFilter(e.target.value)}
                />
              </div>
            </div>

            {/* Lọc ngày lập đơn */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Thời gian tạo đơn</label>
                {(dateRange.start || dateRange.end) && (
                  <button onClick={() => setDateRange({ start: '', end: '' })} className="text-[10px] text-slate-400 hover:text-rose-500 font-bold uppercase">Xóa</button>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 uppercase">Từ</span>
                  <input 
                    type="date" 
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border-none rounded-xl text-xs font-black text-slate-700 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    value={dateRange.start}
                    onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
                  />
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 uppercase">Đến</span>
                  <input 
                    type="date" 
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border-none rounded-xl text-xs font-black text-slate-700 focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    value={dateRange.end}
                    onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
                  />
                </div>
              </div>
            </div>

            {/* Nút xuất excel */}
            {userRole !== 'production' && (
              <button 
                onClick={exportOrders}
                className="w-full py-2.5 bg-slate-900 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-slate-850 active:scale-[0.98] transition-all shadow-sm shrink-0"
              >
                <Download className="w-4 h-4" />
                Xuất file Excel
              </button>
            )}

            {/* Nhóm trạng thái */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex justify-between items-center">
                <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Trạng thái đơn</span>
                {selectedStatuses.length > 0 && (
                  <button onClick={() => updateParams({ status: null })} className="text-[10px] text-indigo-500 font-bold hover:underline uppercase">Xóa lọc</button>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                {STATUS_OPTIONS.map((status) => {
                  const isActive = selectedStatuses.includes(status.id);
                  return (
                    <label 
                      key={status.id}
                      className={cn(
                        "flex items-center gap-2 px-3 py-1.5 rounded-xl cursor-pointer transition-all border text-[11px] font-bold uppercase tracking-tight",
                        isActive
                          ? "bg-indigo-600 border-indigo-600 text-white shadow-sm shadow-indigo-100"
                          : "bg-white border-slate-200 text-slate-600 hover:border-indigo-200 hover:bg-indigo-50/10"
                      )}
                    >
                      <input type="checkbox" className="hidden" checked={isActive} onChange={() => toggleStatus(status.id)} />
                      <div className={cn("w-1.5 h-1.5 rounded-full", isActive ? "bg-white" : status.color)} />
                      <span className="truncate">{status.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Nhóm thanh toán */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex justify-between items-center">
                <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Thanh toán</span>
                {selectedPayments.length > 0 && (
                  <button onClick={() => updateParams({ payment: null })} className="text-[10px] text-emerald-500 font-bold hover:underline uppercase">Xóa lọc</button>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                {PAYMENT_OPTIONS.map((payment) => {
                  const isActive = selectedPayments.includes(payment.id);
                  return (
                    <label 
                      key={payment.id}
                      className={cn(
                        "flex items-center gap-2 px-3 py-1.5 rounded-xl cursor-pointer transition-all border text-[11px] font-bold uppercase tracking-tight",
                        isActive
                          ? "bg-emerald-600 border-emerald-600 text-white shadow-sm shadow-emerald-100"
                          : "bg-white border-slate-200 text-slate-600 hover:border-emerald-200 hover:bg-emerald-50/10"
                      )}
                    >
                      <input type="checkbox" className="hidden" checked={isActive} onChange={() => togglePayment(payment.id)} />
                      <div className={cn("w-1.5 h-1.5 rounded-full", isActive ? "bg-white" : payment.color)} />
                      <span className="truncate">{payment.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Nhóm Người tạo */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex justify-between items-center">
                <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Người tạo đơn</span>
                {selectedCreators.length > 0 && (
                  <button onClick={() => updateParams({ creator: null })} className="text-[10px] text-amber-600 font-bold hover:underline uppercase">Xóa lọc</button>
                )}
              </div>
              <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto custom-scrollbar pr-1">
                {users.map((user) => {
                  const isActive = selectedCreators.includes(user.uid);
                  return (
                    <label 
                      key={user.uid}
                      className={cn(
                        "flex items-center gap-2 px-3 py-1.5 rounded-xl cursor-pointer transition-all border text-[11px] font-bold uppercase tracking-tight",
                        isActive
                          ? "bg-amber-500 border-amber-500 text-white shadow-sm shadow-amber-100"
                          : "bg-white border-slate-200 text-slate-600 hover:border-amber-200 hover:bg-amber-50/10"
                      )}
                    >
                      <input type="checkbox" className="hidden" checked={isActive} onChange={() => toggleCreator(user.uid)} />
                      <div className="w-4 h-4 rounded-full bg-slate-200 flex items-center justify-center text-[8px] font-black text-slate-500 overflow-hidden shrink-0">
                        {user.displayName ? user.displayName.slice(0, 1).toUpperCase() : user.email.slice(0, 1).toUpperCase()}
                      </div>
                      <span className="truncate">{user.displayName || user.email.split('@')[0]}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Thống kê Tổng công nợ chưa thu */}
            {userRole !== 'production' && (title === 'Quản lý đơn hàng' || title === 'Quản lý công nợ') && (
              <div className="pt-3 border-t-2 border-dashed border-slate-100 flex flex-col gap-1">
                <span className="text-[10px] font-black text-rose-400 uppercase tracking-wider">Tổng công nợ chưa thu:</span>
                <span className="text-lg font-black text-rose-600 tracking-tight">{formatCurrency(totalDebt)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pagination Component */}
      {totalPages > 1 && (
        <div className="bg-white px-6 py-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-sm font-bold text-slate-500">
            Hiển thị <span className="text-slate-900">{(currentPage - 1) * 10 + 1}-{Math.min(currentPage * 10, filteredOrders.length)}</span> trong tổng số <span className="text-slate-900">{filteredOrders.length}</span> đơn hàng
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full py-1">
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:border-slate-200 transition-all cursor-pointer disabled:cursor-not-allowed shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {pageNumbers.map((page, idx) => {
              if (page === '...') {
                return (
                  <span key={`ellipsis-${idx}`} className="px-3 py-1.5 text-slate-400 font-bold shrink-0 select-none">
                    ...
                  </span>
                );
              }
              return (
                <button
                  key={`page-${page}`}
                  onClick={() => setCurrentPage(Number(page))}
                  className={cn(
                    "min-w-10 h-10 px-3 rounded-xl font-bold transition-all border text-sm cursor-pointer shrink-0",
                    currentPage === page
                      ? "bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-100"
                      : "bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                  )}
                >
                  {page}
                </button>
              );
            })}
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:border-slate-200 transition-all cursor-pointer disabled:cursor-not-allowed shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Quick View Tooltip */}
      <AnimatePresence>
        {hoveredOrder && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            style={{ 
              position: 'fixed',
              left: mousePos.x + 20,
              top: mousePos.y + 20,
              zIndex: 100,
              pointerEvents: 'none'
            }}
            className="bg-slate-800/80 backdrop-blur-md text-white p-4 rounded-2xl shadow-2xl border border-white/20 min-w-[300px] max-w-[400px]"
          >
            <div className="flex justify-between items-center mb-3 pb-2 border-b border-white/10">
              <p className="text-[10px] font-black text-indigo-300 uppercase tracking-widest">Sản phẩm trong đơn {hoveredOrder.orderCode}</p>
              <span className="text-[10px] bg-indigo-500/30 text-indigo-200 px-2 py-0.5 rounded-full font-bold">{hoveredOrder.items.length} hạng mục</span>
            </div>
            <div className="space-y-3">
              {hoveredOrder.items.slice(0, 8).map((item, idx) => (
                <div key={idx} className="flex justify-between items-center gap-4 group/item">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate text-slate-100">{item.name}</p>
                  </div>
                  <div className="shrink-0 flex items-center gap-1.5 bg-white/5 px-2 py-0.5 rounded-lg border border-white/5">
                    <span className="text-xs font-black text-indigo-400">{item.quantity}</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">{item.unit}</span>
                  </div>
                </div>
              ))}
              {hoveredOrder.items.length > 8 && (
                <p className="text-[10px] text-slate-500 italic text-center pt-2 border-t border-white/5">
                  Và {hoveredOrder.items.length - 8} sản phẩm khác...
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Status Notification */}
      <AnimatePresence>
        {incompleteOrdersCount > 0 && title === 'Quản lý đơn hàng' && (
          <motion.div
            initial={{ opacity: 0, y: 100, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 100, scale: 0.8 }}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="fixed bottom-4 right-4 z-50 pointer-events-auto"
          >
            <div 
              onClick={() => updateParams({ status: 'quote,pending,processing' })}
              className="bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-2xl border border-white/10 flex items-center gap-2.5 group hover:bg-slate-800 transition-all cursor-pointer"
              title="Nhấp để lọc các đơn chưa hoàn tất"
            >
              <div className="w-8 h-8 bg-amber-500/20 rounded-xl flex items-center justify-center shrink-0">
                <AlertCircle className="w-4 h-4 text-amber-500 animate-pulse" />
              </div>
              <div className="leading-tight">
                <p className="text-sm font-black tabular-nums flex items-baseline gap-1">
                  <span>{incompleteOrdersCount}</span>
                  <span className="text-[9px] font-bold text-slate-400 lowercase">đơn</span>
                </p>
                <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Chưa hoàn tất</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const OrderForm = ({ initialOrder, orders = [], onSave, onCancel, userRole, onPrint, onCopy }: { initialOrder?: Order, orders?: Order[], onSave: (o: any) => void, onCancel: () => void, userRole?: string, onPrint: (order: Order, type: 'quote' | 'delivery' | 'payment_request') => void, onCopy?: (order: Order) => void }) => {
  const isProduction = userRole === 'production';
  const isAdmin = userRole === 'admin';
  const isCompletedAndPaid = initialOrder?.status === 'completed' && initialOrder?.paymentStatus === 'paid';
  const isLocked = !isAdmin && isCompletedAndPaid;
  const isReadOnly = isLocked; // Only locked orders are fully read-only
  const isStaffReadOnly = isProduction; // Production staff can't edit most fields

  const [formData, setFormData] = useState({
    customerName: initialOrder?.customerName || '',
    customerPhone: initialOrder?.customerPhone || '',
    customerAddress: initialOrder?.customerAddress || '',
    customerTaxId: initialOrder?.customerTaxId || '',
    vatInvoiceCode: initialOrder?.vatInvoiceCode || '',
    vatInvoiceDate: initialOrder?.vatInvoiceDate || '',
    status: initialOrder?.status || 'quote',
    paymentStatus: initialOrder?.paymentStatus || 'unpaid',
    paidAmount: initialOrder?.paidAmount || 0,
    vatRate: initialOrder?.vatRate ?? 8,
    items: initialOrder?.items || [{ name: '', unit: 'Cái', quantity: 1, price: 0, printingInfo: '', productionNote: '' }]
  });

  const subTotal = formData.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
  const vatAmount = Math.round(subTotal * (formData.vatRate / 100));
  const totalAmount = subTotal + vatAmount;
  const debtAmount = totalAmount - formData.paidAmount;

  const customers = useMemo(() => {
    const map = new Map<string, { phone: string, address: string, taxId: string }>();
    orders.forEach(o => {
      if (o.customerName) {
        const key = o.customerName.trim().toLowerCase();
        if (!map.has(key)) {
          map.set(key, { 
            phone: o.customerPhone || '', 
            address: o.customerAddress || '', 
            taxId: o.customerTaxId || '' 
          });
        }
      }
    });
    return Array.from(map.entries()).map(([key, data]) => {
      const originalName = orders.find(o => o.customerName.trim().toLowerCase() === key)?.customerName || key;
      return { name: originalName, ...data };
    });
  }, [orders]);

  const handleAddItem = () => {
    setFormData({ ...formData, items: [...formData.items, { name: '', unit: 'Cái', quantity: 1, price: 0, printingInfo: '', productionNote: '' }] });
  };

  const handleRemoveItem = (index: number) => {
    setFormData({ ...formData, items: formData.items.filter((_, i) => i !== index) });
  };

  const handleItemChange = (index: number, field: keyof OrderItem, value: any) => {
    const newItems = [...formData.items];
    newItems[index] = { ...newItems[index], [field]: value };
    setFormData({ ...formData, items: newItems });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...formData,
      subTotal,
      vatAmount,
      totalAmount,
      debtAmount,
      updatedAt: serverTimestamp()
    });
  };

  return (
    <div className="max-w-6xl mx-auto bg-white p-8 rounded-3xl shadow-xl border border-slate-100 animate-in zoom-in-95 duration-300">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold text-slate-900">{initialOrder ? 'Chi tiết đơn hàng' : 'Tạo đơn hàng mới'}</h1>
        <div className="flex items-center gap-2">
          {initialOrder && !isProduction && (
            <>
              {onCopy && (
                <button 
                  type="button"
                  onClick={() => onCopy(initialOrder)}
                  className="p-2 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 rounded-xl transition-all flex items-center gap-2 px-3 border border-slate-100 bg-slate-50 hover:border-cyan-100"
                  title="Sao chép đơn hàng này (Tái bản)"
                >
                  <Copy className="w-5 h-5 text-cyan-500" />
                  <span className="text-sm font-bold text-slate-700">Sao chép đơn</span>
                </button>
              )}
              <button 
                type="button"
                onClick={() => onPrint(initialOrder, 'quote')}
                className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all flex items-center gap-2 px-3"
              >
                <Receipt className="w-5 h-5" />
                <span className="text-sm font-bold">Báo giá</span>
              </button>
              <button 
                type="button"
                onClick={() => onPrint(initialOrder, 'delivery')}
                className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all flex items-center gap-2 px-3"
              >
                <Truck className="w-5 h-5" />
                <span className="text-sm font-bold">Giao hàng</span>
              </button>
              <button 
                type="button"
                onClick={() => onPrint(initialOrder, 'payment_request')}
                className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-all flex items-center gap-2 px-3"
              >
                <CreditCard className="w-5 h-5" />
                <span className="text-sm font-bold">Thanh toán</span>
              </button>
              <Link
                to={`/contracts?orderId=${initialOrder.id}`}
                className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all flex items-center gap-2 px-3"
                title="Tạo hợp đồng từ báo giá / đơn hàng này"
              >
                <ScrollText className="w-5 h-5" />
                <span className="text-sm font-bold">Hợp đồng</span>
              </Link>
            </>
          )}
          <button onClick={onCancel} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
            <X className="w-6 h-6 text-slate-400" />
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">Tên khách hàng *</label>
            <input 
              required
              type="text" 
              list="customer-suggestions"
              disabled={isReadOnly}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
              value={formData.customerName}
              onChange={(e) => {
                const name = e.target.value;
                const found = customers.find(c => c.name === name);
                if (found) {
                  setFormData({ 
                    ...formData, 
                    customerName: name, 
                    customerPhone: found.phone || formData.customerPhone,
                    customerAddress: found.address || formData.customerAddress,
                    customerTaxId: found.taxId || formData.customerTaxId
                  });
                } else {
                  setFormData({ ...formData, customerName: name });
                }
              }}
            />
            <datalist id="customer-suggestions">
              {customers.map((c, i) => (
                <option key={i} value={c.name} />
              ))}
            </datalist>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">Số điện thoại</label>
            <input 
              type="text" 
              disabled={isReadOnly}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
              value={formData.customerPhone}
              onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })}
            />
          </div>
          <div className="space-y-2 md:col-span-2">
            <label className="text-sm font-bold text-slate-700">Địa chỉ khách hàng</label>
            <input 
              type="text" 
              disabled={isReadOnly}
              placeholder="VD: 123 Đường ABC, Quận X, TP. HCM"
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
              value={formData.customerAddress}
              onChange={(e) => setFormData({ ...formData, customerAddress: e.target.value })}
            />
          </div>
          {!isProduction && (
            <>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">Mã số thuế khách hàng</label>
                <input 
                  type="text" 
                  className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono disabled:opacity-60"
                  value={formData.customerTaxId}
                  onChange={(e) => setFormData({ ...formData, customerTaxId: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">Mã hóa đơn VAT</label>
                <input 
                  type="text" 
                  className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono"
                  placeholder="Nhập mã hóa đơn..."
                  value={formData.vatInvoiceCode}
                  onChange={(e) => setFormData({ ...formData, vatInvoiceCode: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">Ngày xuất hóa đơn VAT</label>
                <input 
                  type="date" 
                  className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500"
                  value={formData.vatInvoiceDate}
                  onChange={(e) => setFormData({ ...formData, vatInvoiceDate: e.target.value })}
                />
              </div>
            </>
          )}
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">Trạng thái đơn hàng</label>
            <select 
              disabled={isLocked || (isProduction && initialOrder?.status === 'quote')}
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
            >
              {(!isProduction || initialOrder?.status === 'quote') && <option value="quote">Báo giá</option>}
              {(!isProduction || initialOrder?.status === 'pending') && <option value="pending">Chờ xử lý</option>}
              <option value="processing">Đang in</option>
              <option value="completed">Hoàn thành</option>
              {!isProduction && <option value="cancelled">Đã hủy</option>}
            </select>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-bold text-slate-900">Danh mục in ấn</h3>
          </div>
          <div className={cn(
            "hidden md:grid gap-3 px-4 mb-2",
            isProduction 
              ? "grid-cols-[40px_1fr_80px_80px]" 
              : "grid-cols-[40px_1fr_80px_80px_120px_120px_40px]"
          )}>
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">STT</span>
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Tên sản phẩm</span>
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">ĐVT</span>
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">SL</span>
            {!isProduction && (
              <>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Đơn giá</span>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Thành tiền</span>
                <span></span>
              </>
            )}
          </div>
          <div className="space-y-4">
            {formData.items.map((item, index) => (
              <div key={index} className="p-4 bg-slate-50 rounded-2xl space-y-3 animate-in slide-in-from-right-4 duration-200">
                <div className={cn(
                  "grid grid-cols-1 gap-3 items-start",
                  isProduction 
                    ? "md:grid-cols-[40px_1fr_80px_80px]" 
                    : "md:grid-cols-[40px_1fr_80px_80px_120px_120px_40px]"
                )}>
                  <div className="hidden md:flex items-center justify-center h-10 font-bold text-slate-400 text-sm">
                    {index + 1}
                  </div>
                  <input 
                    required
                    disabled={isReadOnly || isStaffReadOnly}
                    placeholder="Tên sản phẩm"
                    className="w-full px-4 py-2 bg-white border-none rounded-xl focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                    value={item.name}
                    onChange={(e) => handleItemChange(index, 'name', e.target.value)}
                  />
                  <input 
                    required
                    disabled={isReadOnly || isStaffReadOnly}
                    placeholder="ĐVT"
                    className="w-full px-4 py-2 bg-white border-none rounded-xl focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 text-center"
                    value={item.unit}
                    onChange={(e) => handleItemChange(index, 'unit', e.target.value)}
                  />
                  <input 
                    required
                    disabled={isReadOnly || isStaffReadOnly}
                    type="number"
                    placeholder="SL"
                    className="w-full px-4 py-2 bg-white border-none rounded-xl focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 text-center"
                    value={item.quantity}
                    onChange={(e) => handleItemChange(index, 'quantity', Number(e.target.value))}
                  />
                  {!isProduction && (
                    <>
                      <input 
                        required
                        disabled={isReadOnly || isStaffReadOnly}
                        type="number"
                        placeholder="Đơn giá"
                        className="w-full px-4 py-2 bg-white border-none rounded-xl focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 text-right"
                        value={item.price}
                        onChange={(e) => handleItemChange(index, 'price', Number(e.target.value))}
                      />
                      <div className="hidden md:flex items-center justify-end h-10 px-2 font-bold text-slate-900 text-sm">
                        {formatCurrency(item.quantity * item.price)}
                      </div>
                    </>
                  )}
                  {!isProduction && (
                    <button 
                      type="button" 
                      disabled={isReadOnly || isStaffReadOnly}
                      onClick={() => handleRemoveItem(index)}
                      className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors flex items-center justify-center disabled:opacity-30"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">Thông tin sản phẩm</label>
                    <textarea 
                      disabled={isReadOnly || isStaffReadOnly}
                      placeholder="Thông tin in ấn (VD: Kích thước, chất liệu, gia công...)"
                      className="w-full px-4 py-2 bg-white border-none rounded-xl focus:ring-2 focus:ring-indigo-500 text-sm disabled:opacity-60"
                      rows={2}
                      value={item.printingInfo}
                      onChange={(e) => handleItemChange(index, 'printingInfo', e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">Ghi chú sản xuất</label>
                    <textarea 
                      disabled={isReadOnly || isStaffReadOnly || isProduction}
                      placeholder="Ghi chú cho bộ phận sản xuất..."
                      className="w-full px-4 py-2 bg-white border-none rounded-xl focus:ring-2 focus:ring-indigo-500 text-sm disabled:opacity-60"
                      rows={2}
                      value={item.productionNote || ''}
                      onChange={(e) => handleItemChange(index, 'productionNote', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
          {!isProduction && (
            <button 
              type="button" 
              disabled={isReadOnly}
              onClick={handleAddItem}
              className="w-full py-3 border-2 border-dashed border-slate-200 rounded-2xl text-slate-500 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 transition-all font-bold flex items-center justify-center gap-2 group disabled:opacity-30"
            >
              <div className="p-1 bg-slate-100 group-hover:bg-indigo-100 rounded-full transition-colors">
                <Plus className="w-4 h-4" />
              </div>
              Thêm hạng mục mới
            </button>
          )}
        </div>

        {!isProduction && (
          <div className="bg-slate-50 p-6 rounded-2xl space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-slate-600 font-medium">Tạm tính:</span>
              <span className="text-lg font-semibold text-slate-900">{formatCurrency(subTotal)}</span>
            </div>
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-slate-600 font-medium">Thuế VAT (%):</span>
                <input 
                  type="number" 
                  min="0"
                  max="100"
                  step="any"
                  disabled={isReadOnly}
                  className="w-20 px-2 py-1 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm font-bold text-center disabled:opacity-60"
                  value={formData.vatRate}
                  onChange={(e) => setFormData({ ...formData, vatRate: e.target.value === '' ? 0 : Number(e.target.value) })}
                />
                {!isReadOnly && (
                  <div className="flex items-center gap-1">
                    {[0, 8, 10].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setFormData({ ...formData, vatRate: rate })}
                        className={`px-2 py-0.5 text-xs font-semibold rounded-md border transition-colors ${
                          formData.vatRate === rate
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {rate}%
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <span className="text-lg font-semibold text-slate-900">{formatCurrency(vatAmount)}</span>
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-slate-200">
              <span className="text-slate-600 font-bold">Tổng cộng:</span>
              <span className="text-xl font-bold text-slate-900">{formatCurrency(totalAmount)}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">Đã thanh toán</label>
                <input 
                  type="number" 
                  disabled={isReadOnly}
                  className="w-full px-4 py-3 bg-white border-none rounded-xl focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                  value={formData.paidAmount}
                  onChange={(e) => setFormData({ ...formData, paidAmount: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700">Trạng thái thanh toán</label>
                <select 
                  disabled={isReadOnly}
                  className="w-full px-4 py-3 bg-white border-none rounded-xl focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                  value={formData.paymentStatus}
                  onChange={(e) => setFormData({ ...formData, paymentStatus: e.target.value as any })}
                >
                  <option value="unpaid">Chưa trả</option>
                  <option value="partial">Trả một phần</option>
                  <option value="paid">Đã trả</option>
                </select>
              </div>
            </div>
            <div className="flex justify-between items-center pt-4 border-t border-slate-200">
              <span className="text-rose-600 font-bold">Còn nợ:</span>
              <span className="text-xl font-bold text-rose-600">{formatCurrency(debtAmount)}</span>
            </div>
          </div>
        )}

        <div className="flex gap-4 pt-4">
          {!isLocked && (
            <button 
              type="submit" 
              className="flex-1 bg-indigo-600 text-white py-4 rounded-2xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
            >
              {initialOrder ? 'Lưu thay đổi' : 'Tạo đơn hàng'}
            </button>
          )}
          <button 
            type="button" 
            onClick={onCancel}
            className={cn(
              "py-4 rounded-2xl font-bold transition-all",
              isLocked ? "flex-1 bg-slate-100 text-slate-600 hover:bg-slate-200" : "px-8 border border-slate-200 text-slate-600 hover:bg-slate-50"
            )}
          >
            {isLocked ? 'Đóng' : 'Hủy'}
          </button>
        </div>
      </form>
    </div>
  );
};

const SupplierOrderList = ({ orders, onEdit, onDelete, userRole, users = [] }: { 
  orders: SupplierOrder[], 
  onEdit: (o: SupplierOrder) => void, 
  onDelete: (id: string) => void,
  userRole?: string,
  users?: UserProfile[] 
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  
  const filter = searchParams.get('q') || '';
  const [localFilter, setLocalFilter] = useState(filter);

  // Synchronize local filter state when searchParams.get('q') changes externally (like clear button)
  useEffect(() => {
    setLocalFilter(filter);
  }, [filter]);

  const statusFilter = (searchParams.get('status') as SupplierOrderStatus | 'all') || 'all';
  const typeFilter = (searchParams.get('type') as MaterialType | 'all') || 'all';
  const dateRange = {
    start: searchParams.get('start') || '',
    end: searchParams.get('end') || ''
  };

  const updateParams = (updates: Record<string, string | null>) => {
    setSearchParams(prev => {
      Object.entries(updates).forEach(([key, value]) => {
        if (value && value !== 'all') {
          prev.set(key, value);
        } else {
          prev.delete(key);
        }
      });
      return prev;
    }, { replace: true });
  };

  const setFilter = (val: string) => updateParams({ q: val });
  const setStatusFilter = (val: string) => updateParams({ status: val });
  const setTypeFilter = (val: string) => updateParams({ type: val });
  const setDateRange = (range: { start: string, end: string }) => updateParams({ start: range.start, end: range.end });

  // Debounced effect to update search URL param
  useEffect(() => {
    const timer = setTimeout(() => {
      if (localFilter !== filter) {
        setFilter(localFilter);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [localFilter, filter]);

  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const navigate = useNavigate();

  const getCreatorName = (uid: string) => {
    const creator = users.find(u => u.uid === uid);
    return creator ? (creator.displayName || creator.email) : 'Không rõ';
  };

  const filteredOrders = orders.filter(o => {
    const matchesSearch = o.supplierName.toLowerCase().includes(filter.toLowerCase()) || 
                         o.description.toLowerCase().includes(filter.toLowerCase()) ||
                         o.supplierTaxId?.toLowerCase().includes(filter.toLowerCase());
    const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
    const matchesType = typeFilter === 'all' || o.materialType === typeFilter;
    
    let matchesDate = true;
    if (dateRange.start || dateRange.end) {
      const orderDate = o.createdAt.toDate();
      const start = dateRange.start ? startOfDay(parseISO(dateRange.start)) : null;
      const end = dateRange.end ? endOfDay(parseISO(dateRange.end)) : null;
      
      if (start && end) {
        matchesDate = isWithinInterval(orderDate, { start, end });
      } else if (start) {
        matchesDate = orderDate >= start;
      } else if (end) {
        matchesDate = orderDate <= end;
      }
    }

    return matchesSearch && matchesStatus && matchesType && matchesDate;
  });

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Quản lý nhà cung cấp</h1>
        <button 
          onClick={() => navigate('/suppliers/new')}
          className="bg-indigo-600 text-white px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-indigo-700 transition-all shadow-md shadow-indigo-100"
        >
          <Plus className="w-5 h-5" />
          Tạo đơn mua mới
        </button>
      </div>

      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 flex flex-col gap-4">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
            <input 
              type="text" 
              placeholder="Tìm theo tên nhà cung cấp hoặc nội dung..." 
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 transition-all"
              value={localFilter}
              onChange={(e) => setLocalFilter(e.target.value)}
            />
          </div>
          <select 
            className="px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 transition-all text-slate-600"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="pending">Chờ nhận</option>
            <option value="received">Đã nhận</option>
            <option value="cancelled">Đã hủy</option>
          </select>
          <select 
            className="px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 transition-all text-slate-600"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
          >
            <option value="all">Tất cả loại</option>
            <option value="paper">Giấy</option>
            <option value="ink">Mực</option>
            <option value="outsourcing">Gia công ngoài</option>
            <option value="other">Khác</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-50">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Lọc theo ngày:</span>
          </div>
          <div className="flex items-center gap-2">
            <input 
              type="date" 
              className="text-sm border-none bg-slate-50 rounded-lg px-2 py-1 focus:ring-2 focus:ring-indigo-500"
              value={dateRange.start}
              onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
            />
            <span className="text-slate-400 text-xs">đến</span>
            <input 
              type="date" 
              className="text-sm border-none bg-slate-50 rounded-lg px-2 py-1 focus:ring-2 focus:ring-indigo-500"
              value={dateRange.end}
              onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
            />
            {(dateRange.start || dateRange.end) && (
              <button 
                onClick={() => setDateRange({ start: '', end: '' })}
                className="text-xs text-rose-500 font-bold hover:underline ml-2"
              >
                Xóa lọc ngày
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 border-bottom border-slate-100">
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Nhà cung cấp</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Loại vật tư</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Tổng tiền</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Trạng thái</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Thanh toán</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Ngày tạo</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.map(order => (
                <tr key={order.id} className="hover:bg-slate-50 transition-colors group">
                  <td className="px-6 py-4">
                    <p className="font-bold text-slate-900">{order.supplierName}</p>
                    <p className="text-xs text-slate-500 truncate max-w-[200px]">{order.description}</p>
                    {order.vatInvoiceCode && <p className="text-[10px] font-mono text-indigo-600 font-bold mt-1">VAT: {order.vatInvoiceCode}</p>}
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-1 rounded-lg">
                      {order.materialType === 'paper' ? 'Giấy' : 
                       order.materialType === 'ink' ? 'Mực' : 
                       order.materialType === 'outsourcing' ? 'Gia công' : 'Khác'}
                    </span>
                  </td>
                  <td className="px-6 py-4 font-semibold text-slate-900">{formatCurrency(order.totalAmount)}</td>
                  <td className="px-6 py-4">
                    <span className={cn(
                      "text-xs font-bold px-2 py-1 rounded-full",
                      order.status === 'received' ? "bg-emerald-50 text-emerald-600" :
                      order.status === 'cancelled' ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600"
                    )}>
                      {order.status === 'pending' ? 'Chờ nhận' : 
                       order.status === 'received' ? 'Đã nhận' : 'Đã hủy'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn(
                      "text-xs font-bold px-2 py-1 rounded-full",
                      order.paymentStatus === 'paid' ? "bg-emerald-50 text-emerald-600" :
                      order.paymentStatus === 'partial' ? "bg-amber-50 text-amber-600" : "bg-rose-50 text-rose-600"
                    )}>
                      {order.paymentStatus === 'paid' ? 'Đã trả' : 
                       order.paymentStatus === 'partial' ? 'Trả một phần' : 'Chưa trả'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-slate-500">{format(order.createdAt.toDate(), 'dd/MM/yyyy')}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button 
                        onClick={() => onEdit(order)}
                        className="text-indigo-600 hover:text-indigo-800 font-medium text-sm transition-colors px-3 py-1 hover:bg-indigo-50 rounded-lg"
                      >
                        Chi tiết
                      </button>
                      {userRole === 'admin' && (
                        <button 
                          onClick={() => setConfirmDelete(order.id)}
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                          title="Xóa đơn mua"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="w-16 h-16 bg-rose-50 rounded-2xl flex items-center justify-center mb-6 mx-auto">
              <Trash2 className="w-8 h-8 text-rose-600" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 text-center mb-2">Xác nhận xóa?</h3>
            <p className="text-slate-500 text-center mb-8">Hành động này không thể hoàn tác. Bạn có chắc chắn muốn xóa đơn mua này?</p>
            <div className="flex gap-3">
              <button 
                onClick={() => setConfirmDelete(null)}
                className="flex-1 px-4 py-3 border border-slate-200 text-slate-600 rounded-xl font-bold hover:bg-slate-50 transition-all"
              >
                Hủy
              </button>
              <button 
                onClick={() => {
                  onDelete(confirmDelete);
                  setConfirmDelete(null);
                }}
                className="flex-1 px-4 py-3 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 transition-all shadow-lg shadow-rose-100"
              >
                Xóa ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const SupplierOrderForm = ({ 
  initialOrder, 
  onSave, 
  onCancel, 
  userRole, 
  supplierOrders = [] 
}: { 
  initialOrder?: SupplierOrder, 
  onSave: (o: any) => void, 
  onCancel: () => void, 
  userRole?: string,
  supplierOrders?: SupplierOrder[]
}) => {
  const [formData, setFormData] = useState({
    supplierName: initialOrder?.supplierName || '',
    supplierPhone: initialOrder?.supplierPhone || '',
    supplierAddress: initialOrder?.supplierAddress || '',
    supplierTaxId: initialOrder?.supplierTaxId || '',
    bankName: initialOrder?.bankName || '',
    bankAccountName: initialOrder?.bankAccountName || '',
    bankAccountNumber: initialOrder?.bankAccountNumber || '',
    materialType: initialOrder?.materialType || 'paper',
    description: initialOrder?.description || '',
    vatInvoiceCode: initialOrder?.vatInvoiceCode || '',
    totalAmount: initialOrder?.totalAmount || 0,
    paidAmount: initialOrder?.paidAmount || 0,
    status: initialOrder?.status || 'pending',
    paymentStatus: initialOrder?.paymentStatus || 'unpaid'
  });

  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<SupplierOrder[]>([]);

  const uniqueSuppliers = useMemo(() => {
    const seen = new Set();
    return supplierOrders.filter(order => {
      const duplicate = seen.has(order.supplierName.toLowerCase().trim());
      seen.add(order.supplierName.toLowerCase().trim());
      return !duplicate;
    });
  }, [supplierOrders]);

  const debtAmount = formData.totalAmount - formData.paidAmount;

  const handleNameChange = (name: string) => {
    setFormData({ ...formData, supplierName: name });
    if (name.trim()) {
      const filtered = uniqueSuppliers.filter(s => 
        s.supplierName.toLowerCase().includes(name.toLowerCase())
      );
      setSuggestions(filtered);
      setShowSuggestions(filtered.length > 0);
    } else {
      setShowSuggestions(false);
    }
  };

  const selectSupplier = (supplier: SupplierOrder) => {
    setFormData({
      ...formData,
      supplierName: supplier.supplierName,
      supplierPhone: supplier.supplierPhone || '',
      supplierAddress: supplier.supplierAddress || '',
      supplierTaxId: supplier.supplierTaxId || '',
      bankName: supplier.bankName || '',
      bankAccountName: supplier.bankAccountName || '',
      bankAccountNumber: supplier.bankAccountNumber || '',
    });
    setShowSuggestions(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...formData,
      debtAmount,
      updatedAt: serverTimestamp()
    });
  };

  return (
    <div className="max-w-4xl mx-auto bg-white p-8 rounded-3xl shadow-xl border border-slate-100 animate-in zoom-in-95 duration-300">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold text-slate-900">{initialOrder ? 'Cập nhật đơn mua' : 'Tạo đơn mua mới'}</h1>
        <button onClick={onCancel} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
          <X className="w-6 h-6 text-slate-400" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2 relative">
            <label className="text-sm font-bold text-slate-700">Tên nhà cung cấp *</label>
            <input 
              required
              type="text" 
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500"
              value={formData.supplierName}
              onChange={(e) => handleNameChange(e.target.value)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
            />
            {showSuggestions && (
              <div className="absolute z-50 w-full mt-1 bg-white border border-slate-100 rounded-xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                {suggestions.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="w-full text-left px-4 py-3 hover:bg-indigo-50 transition-colors flex flex-col border-b border-slate-50 last:border-none"
                    onClick={() => selectSupplier(s)}
                  >
                    <span className="font-bold text-slate-900">{s.supplierName}</span>
                    <span className="text-[10px] text-slate-500 truncate">{s.supplierAddress}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">Số điện thoại</label>
            <input 
              type="text" 
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500"
              value={formData.supplierPhone}
              onChange={(e) => setFormData({ ...formData, supplierPhone: e.target.value })}
            />
          </div>
          <div className="space-y-2 md:col-span-2">
            <label className="text-sm font-bold text-slate-700">Địa chỉ</label>
            <input 
              type="text" 
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500"
              value={formData.supplierAddress}
              onChange={(e) => setFormData({ ...formData, supplierAddress: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">Mã số thuế</label>
            <input 
              type="text" 
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono"
              value={formData.supplierTaxId}
              onChange={(e) => setFormData({ ...formData, supplierTaxId: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">Mã hóa đơn VAT</label>
            <input 
              type="text" 
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono"
              value={formData.vatInvoiceCode}
              onChange={(e) => setFormData({ ...formData, vatInvoiceCode: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">Loại vật tư *</label>
            <select 
              required
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500"
              value={formData.materialType}
              onChange={(e) => setFormData({ ...formData, materialType: e.target.value as any })}
            >
              <option value="paper">Giấy</option>
              <option value="ink">Mực</option>
              <option value="outsourcing">Gia công ngoài</option>
              <option value="other">Khác</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">Trạng thái *</label>
            <select 
              required
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
            >
              <option value="pending">Chờ nhận</option>
              <option value="received">Đã nhận</option>
              <option value="cancelled">Đã hủy</option>
            </select>
          </div>

          <div className="md:col-span-2 p-4 bg-slate-50 rounded-2xl space-y-4">
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">Thông tin thanh toán</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700">Tên ngân hàng</label>
                <input 
                  type="text" 
                  className="w-full px-4 py-2 bg-white border-none rounded-xl focus:ring-2 focus:ring-indigo-500 text-sm"
                  value={formData.bankName}
                  onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700">Số tài khoản</label>
                <input 
                  type="text" 
                  className="w-full px-4 py-2 bg-white border-none rounded-xl focus:ring-2 focus:ring-indigo-500 text-sm font-mono"
                  value={formData.bankAccountNumber}
                  onChange={(e) => setFormData({ ...formData, bankAccountNumber: e.target.value })}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <label className="text-xs font-bold text-slate-700">Tên chủ tài khoản</label>
                <input 
                  type="text" 
                  className="w-full px-4 py-2 bg-white border-none rounded-xl focus:ring-2 focus:ring-indigo-500 text-sm"
                  value={formData.bankAccountName}
                  onChange={(e) => setFormData({ ...formData, bankAccountName: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="space-y-2 md:col-span-2">
            <label className="text-sm font-bold text-slate-700">Nội dung / Ghi chú</label>
            <textarea 
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500"
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">Tổng tiền *</label>
            <input 
              required
              type="number" 
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500"
              value={formData.totalAmount}
              onChange={(e) => setFormData({ ...formData, totalAmount: Number(e.target.value) })}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">Đã thanh toán</label>
            <input 
              type="number" 
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500"
              value={formData.paidAmount}
              onChange={(e) => setFormData({ ...formData, paidAmount: Number(e.target.value) })}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700">Trạng thái thanh toán</label>
            <select 
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500"
              value={formData.paymentStatus}
              onChange={(e) => setFormData({ ...formData, paymentStatus: e.target.value as any })}
            >
              <option value="unpaid">Chưa trả</option>
              <option value="partial">Trả một phần</option>
              <option value="paid">Đã trả</option>
            </select>
          </div>
          <div className="flex items-end pb-3">
            <div className="w-full p-3 bg-rose-50 rounded-xl border border-rose-100">
              <p className="text-[10px] font-bold text-rose-400 uppercase tracking-wider">Còn nợ</p>
              <p className="text-lg font-bold text-rose-600">{formatCurrency(debtAmount)}</p>
            </div>
          </div>
        </div>

        <div className="flex gap-4 pt-4">
          <button 
            type="submit" 
            className="flex-1 bg-indigo-600 text-white py-4 rounded-2xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
          >
            {initialOrder ? 'Lưu thay đổi' : 'Tạo đơn mua'}
          </button>
          <button 
            type="button" 
            onClick={onCancel}
            className="px-8 py-4 border border-slate-200 text-slate-600 rounded-2xl font-bold hover:bg-slate-50 transition-all"
          >
            Hủy
          </button>
        </div>
      </form>
    </div>
  );
};

const PaymentRequestTool = ({ orders, onPrint }: { orders: Order[], onPrint: (order: Order, type: 'payment_request') => void }) => {
  const [searchCode, setSearchCode] = useState('');
  const [foundOrder, setFoundOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFoundOrder(null);

    if (!searchCode.trim()) {
      setError('Vui lòng nhập mã đơn hàng');
      return;
    }

    const order = orders.find(o => {
      const code = o.orderCode || `AVP-OLD-${o.id.slice(-4).toUpperCase()}`;
      return code.toLowerCase() === searchCode.trim().toLowerCase();
    });

    if (order) {
      setFoundOrder(order);
    } else {
      setError('Không tìm thấy đơn hàng với mã này');
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-black text-slate-900">Phiếu Đề Nghị Thanh Toán</h1>
        <p className="text-slate-500">Nhập mã đơn hàng để tạo phiếu yêu cầu thanh toán nhanh</p>
      </div>

      <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100 space-y-6">
        <form onSubmit={handleSearch} className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
            <input 
              type="text" 
              placeholder="VD: AVP-2304-001..." 
              className="w-full pl-12 pr-4 py-4 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 font-bold text-lg"
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
            />
          </div>
          <button 
            type="submit"
            className="px-8 bg-slate-900 text-white rounded-2xl font-bold hover:bg-slate-800 transition-all shadow-lg"
          >
            Tìm kiếm
          </button>
        </form>

        {error && (
          <div className="p-4 bg-rose-50 text-rose-600 rounded-2xl flex items-center gap-3 animate-in shake duration-300">
            <AlertCircle className="w-5 h-5" />
            <span className="font-bold">{error}</span>
          </div>
        )}

        {foundOrder && (
          <div className="p-6 bg-indigo-50 rounded-3xl border border-indigo-100 space-y-6 animate-in zoom-in-95 duration-300">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-1">Thông tin khách hàng</p>
                <h3 className="text-xl font-black text-slate-900">{foundOrder.customerName}</h3>
                <p className="text-slate-600 font-bold">{foundOrder.customerPhone}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-1">Mã đơn hàng</p>
                <p className="text-lg font-black text-slate-900 font-mono">{foundOrder.orderCode || `AVP-OLD-${foundOrder.id.slice(-4).toUpperCase()}`}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 bg-white rounded-2xl shadow-sm">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Tổng tiền</p>
                <p className="text-lg font-black text-slate-900">{formatCurrency(foundOrder.totalAmount)}</p>
              </div>
              <div className="p-4 bg-white rounded-2xl shadow-sm">
                <p className="text-[10px] font-black text-rose-400 uppercase tracking-widest mb-1">Cần thanh toán</p>
                <p className="text-lg font-black text-rose-600">{formatCurrency(foundOrder.debtAmount)}</p>
              </div>
            </div>

            <button 
              onClick={() => onPrint(foundOrder, 'payment_request')}
              className="w-full flex items-center justify-center gap-3 bg-indigo-600 text-white py-4 rounded-2xl font-bold hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-100"
            >
              <Printer className="w-6 h-6" />
              Xuất phiếu đề nghị thanh toán
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const ActivityLogs = ({ logs }: { logs: ActivityLog[] }) => (
  <div className="space-y-6 animate-in fade-in duration-500">
    <h1 className="text-2xl font-bold text-slate-900">Lịch sử hoạt động</h1>
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      <div className="divide-y divide-slate-100">
        {logs.map(log => (
          <div key={log.id} className="p-4 flex gap-4 items-start hover:bg-slate-50 transition-colors">
            <div className="p-2 bg-indigo-50 rounded-lg">
              <History className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <p className="text-sm text-slate-900">
                <span className="font-bold">{log.userEmail}</span> {log.action}
              </p>
              <p className="text-xs text-slate-500 mt-1">{log.details}</p>
              <p className="text-[10px] text-slate-400 mt-1 uppercase font-bold tracking-wider">
                {format(log.timestamp.toDate(), 'HH:mm:ss dd/MM/yyyy')}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

// --- Price Calculator Component ---

const DEFAULT_PAPER_TYPES: PaperType[] = [
  { id: 'c150', name: 'Couche 150gsm', pricePerA4: 800 },
  { id: 'c300', name: 'Couche 300gsm', pricePerA4: 1500 },
  { id: 'f80', name: 'Ford 80gsm', pricePerA4: 500 },
  { id: 'f100', name: 'Ford 100gsm', pricePerA4: 650 },
  { id: 'br250', name: 'Bristol 250gsm', pricePerA4: 1200 },
  { id: 'decal_giay', name: 'Decal Giấy', pricePerA4: 1600 },
  { id: 'decal_nhua', name: 'Decal Nhựa', pricePerA4: 2200 },
];

const STANDARD_SIZES = [
  { id: 'a3', name: 'A3 (29.7 x 42 cm)', width: 29.7, height: 42 },
  { id: 'a4', name: 'A4 (21 x 29.7 cm)', width: 21, height: 29.7 },
  { id: 'a5', name: 'A5 (14.8 x 21 cm)', width: 14.8, height: 21 },
  { id: 'a6', name: 'A6 (10.5 x 14.8 cm)', width: 10.5, height: 14.8 },
  { id: 'namecard', name: 'Namecard (9 x 5.5 cm)', width: 9, height: 5.5 },
];

const DEFAULT_POST_PROCESSING: PostProcessingType[] = [
  { id: 'lam_bong', name: 'Cán bóng', pricePerM2: 5000, type: 'm2' },
  { id: 'lam_mo', name: 'Cán mờ', pricePerM2: 5000, type: 'm2' },
  { id: 'be_thanh_pham', name: 'Bế thành phẩm', pricePerUnit: 200, type: 'unit' },
  { id: 'can_gap', name: 'Cấn gấp', pricePerUnit: 100, type: 'unit' },
  { id: 'dong_cuon', name: 'Đóng cuốn', pricePerUnit: 2000, type: 'unit' },
];

const DEFAULT_PRINT_CONFIG: PrintConfig = {
  basePrice1Side: 1500,
  basePrice2Sides: 2500,
  tier1Threshold: 200,
  tier1Discount: 0.85,
  tier2Threshold: 500,
  tier2Discount: 0.7,
  tier3Threshold: 1000,
  tier3Discount: 0.6,
  bankName: 'TMCP Tiên Phong (TP Bank)',
  bankAccountName: 'Công ty TNHH TM-DV-SX An Việt Solution',
  bankAccountNumber: '90317874102',
};

const PriceCalculator = ({ 
  isFloating, 
  onClose, 
  userRole,
  paperTypes,
  postProcessing,
  printConfig,
  onUpdatePaper,
  onUpdateProcessing,
  onUpdateConfig,
  isSidebarOpen = true
}: { 
  isFloating?: boolean, 
  onClose?: () => void,
  userRole?: 'admin' | 'staff' | 'production',
  paperTypes: PaperType[],
  postProcessing: PostProcessingType[],
  printConfig: PrintConfig,
  onUpdatePaper: (p: PaperType, action: 'add' | 'update' | 'delete') => void,
  onUpdateProcessing: (p: PostProcessingType, action: 'add' | 'update' | 'delete') => void,
  onUpdateConfig: (c: PrintConfig) => void,
  isSidebarOpen?: boolean
}) => {
  const [activeTab, setActiveTab] = useState<'calc' | 'settings'>('calc');
  const [paperId, setPaperId] = useState(paperTypes[0]?.id || '');
  const [sizeId, setSizeId] = useState(STANDARD_SIZES[1].id);
  const [isCustomSize, setIsCustomSize] = useState(false);
  const [customWidth, setCustomWidth] = useState(10);
  const [customHeight, setCustomHeight] = useState(10);
  const [quantity, setQuantity] = useState(100);
  const [selectedProcessing, setSelectedProcessing] = useState<string[]>([]);
  const [printSide, setPrintSide] = useState<'1' | '2'>('1');
  const [vatRate, setVatRate] = useState(8);
  
  const [dimensions, setDimensions] = useState({ width: 1000, height: 800 });
  const [isResizing, setIsResizing] = useState(false);
  const dragControls = useDragControls();

  // Settings states
  const [editingConfig, setEditingConfig] = useState<PrintConfig>(printConfig);
  const [newPaper, setNewPaper] = useState({ name: '', pricePerA4: 0 });
  const [newProc, setNewProc] = useState({ name: '', pricePerM2: 0, pricePerUnit: 0, type: 'm2' as 'm2' | 'unit' });
  const [editingPaperId, setEditingPaperId] = useState<string | null>(null);
  const [editingProcId, setEditingProcId] = useState<string | null>(null);

  useEffect(() => {
    if (paperTypes.length > 0 && !paperId) {
      setPaperId(paperTypes[0].id);
    }
  }, [paperTypes]);

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
    
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = dimensions.width;
    const startHeight = dimensions.height;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const newWidth = Math.max(400, startWidth + (moveEvent.clientX - startX));
      const newHeight = Math.max(400, startHeight + (moveEvent.clientY - startY));
      setDimensions({ width: newWidth, height: newHeight });
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const calculation = useMemo(() => {
    const paper = paperTypes.find(p => p.id === paperId);
    if (!paper) return { paperCost: 0, printCost: 0, processingCost: 0, subtotal: 0, vat: 0, total: 0, unitPrice: 0 };

    const size = isCustomSize 
      ? { width: customWidth, height: customHeight }
      : STANDARD_SIZES.find(s => s.id === sizeId)!;

    const areaM2 = (size.width * size.height) / 10000;
    const a4AreaM2 = (21 * 29.7) / 10000;
    const paperCost = (areaM2 / a4AreaM2) * paper.pricePerA4 * quantity;
    
    const basePrintPrice = printSide === '1' ? printConfig.basePrice1Side : printConfig.basePrice2Sides;
    let printPricePerSheet = basePrintPrice;
    
    if (quantity >= printConfig.tier3Threshold) printPricePerSheet *= printConfig.tier3Discount;
    else if (quantity >= printConfig.tier2Threshold) printPricePerSheet *= printConfig.tier2Discount;
    else if (quantity >= printConfig.tier1Threshold) printPricePerSheet *= printConfig.tier1Discount;

    const printCost = printPricePerSheet * quantity;

    let processingCost = 0;
    selectedProcessing.forEach(id => {
      const proc = postProcessing.find(p => p.id === id);
      if (proc) {
        if (proc.pricePerM2) {
          processingCost += proc.pricePerM2 * areaM2 * quantity;
        } else if (proc.pricePerUnit) {
          processingCost += proc.pricePerUnit * quantity;
        }
      }
    });

    const subtotal = paperCost + printCost + processingCost;
    const vat = Math.round(subtotal * (vatRate / 100));
    const total = subtotal + vat;

    return {
      paperCost,
      printCost,
      processingCost,
      subtotal,
      vat,
      total,
      unitPrice: total / quantity
    };
  }, [paperId, sizeId, isCustomSize, customWidth, customHeight, quantity, selectedProcessing, printSide, paperTypes, postProcessing, printConfig, vatRate]);

  const handleAddPaper = () => {
    if (!newPaper.name) return;
    const id = newPaper.name.toLowerCase().replace(/\s+/g, '_');
    onUpdatePaper({ ...newPaper, id }, 'add');
    setNewPaper({ name: '', pricePerA4: 0 });
  };

  const handleDeletePaper = (id: string) => {
    onUpdatePaper({ id, name: '', pricePerA4: 0 }, 'delete');
  };

  const handleAddProc = () => {
    if (!newProc.name) return;
    const id = newProc.name.toLowerCase().replace(/\s+/g, '_');
    const newItem: PostProcessingType = { 
      id, 
      name: newProc.name, 
      type: newProc.type,
      pricePerM2: newProc.type === 'm2' ? (newProc.pricePerM2 || 0) : 0,
      pricePerUnit: newProc.type === 'unit' ? (newProc.pricePerUnit || 0) : 0
    };
    onUpdateProcessing(newItem, 'add');
    setNewProc({ name: '', pricePerM2: 0, pricePerUnit: 0, type: 'm2' });
  };

  const handleUpdateProcItem = (id: string, name: string, pricePerM2?: number, pricePerUnit?: number) => {
    const original = postProcessing.find(p => p.id === id);
    if (!original) return;
    const updated: PostProcessingType = { 
      ...original, 
      name, 
      pricePerM2: pricePerM2 || 0, 
      pricePerUnit: pricePerUnit || 0 
    };
    onUpdateProcessing(updated, 'update');
    setEditingProcId(null);
  };

  const handleDeleteProc = (id: string) => {
    onUpdateProcessing({ id, name: '', type: 'm2' }, 'delete');
  };

  const handleSaveConfig = () => {
    onUpdateConfig(editingConfig);
  };

  const handleUpdatePaperItem = (id: string, name: string, pricePerA4: number) => {
    onUpdatePaper({ id, name, pricePerA4 }, 'update');
    setEditingPaperId(null);
  };

  const calcContent = (
    <div className={cn(
      "grid gap-6",
      isFloating ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3" : "grid-cols-1 lg:grid-cols-3 gap-8"
    )}>
      <div className={cn(
        "space-y-4",
        isFloating ? "md:col-span-1 lg:col-span-2" : "lg:col-span-2"
      )}>
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            Thông số sản phẩm
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-500 uppercase">Loại giấy</label>
                <select 
                  value={paperId}
                  onChange={(e) => setPaperId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all text-base font-medium"
                >
                  {paperTypes.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-500 uppercase">Số lượng</label>
                <input 
                  type="number"
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 0))}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all text-base"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-500 uppercase">Mặt in</label>
                <div className="flex gap-2 p-1.5 bg-slate-100 rounded-xl">
                  <button 
                    onClick={() => setPrintSide('1')}
                    className={cn(
                      "flex-1 py-2.5 rounded-lg text-sm font-bold transition-all",
                      printSide === '1' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500"
                    )}
                  >
                    1 mặt
                  </button>
                  <button 
                    onClick={() => setPrintSide('2')}
                    className={cn(
                      "flex-1 py-2.5 rounded-lg text-sm font-bold transition-all",
                      printSide === '2' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500"
                    )}
                  >
                    2 mặt
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-500 uppercase">Kích thước</label>
                <div className="flex gap-2 p-1.5 bg-slate-100 rounded-xl">
                  <button 
                    onClick={() => setIsCustomSize(false)}
                    className={cn(
                      "flex-1 py-2.5 rounded-lg text-sm font-bold transition-all",
                      !isCustomSize ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500"
                    )}
                  >
                    Chuẩn
                  </button>
                  <button 
                    onClick={() => setIsCustomSize(true)}
                    className={cn(
                      "flex-1 py-2.5 rounded-lg text-sm font-bold transition-all",
                      isCustomSize ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500"
                    )}
                  >
                    Tùy chỉnh
                  </button>
                </div>
              </div>
            </div>

            {!isCustomSize ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
                  {STANDARD_SIZES.map(s => (
                    <button
                      key={s.id}
                      onClick={() => setSizeId(s.id)}
                      className={cn(
                        "px-4 py-3 rounded-xl border text-sm font-bold transition-all",
                        sizeId === s.id 
                          ? "border-indigo-600 bg-indigo-50 text-indigo-600" 
                          : "border-slate-200 text-slate-600 hover:border-indigo-200"
                      )}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-6 p-5 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase">Rộng (cm)</label>
                  <input 
                    type="number"
                    value={customWidth}
                    onChange={(e) => setCustomWidth(parseFloat(e.target.value) || 0)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none text-base"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase">Cao (cm)</label>
                  <input 
                    type="number"
                    value={customHeight}
                    onChange={(e) => setCustomHeight(parseFloat(e.target.value) || 0)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none text-base"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Plus className="w-5 h-5 text-indigo-600" />
            Gia công sau in
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {postProcessing.map(proc => (
              <label 
                key={proc.id}
                className={cn(
                  "flex items-center gap-4 p-4 rounded-2xl border cursor-pointer transition-all",
                  selectedProcessing.includes(proc.id)
                    ? "border-indigo-600 bg-indigo-50"
                    : "border-slate-100 hover:border-indigo-200"
                )}
              >
                <input 
                  type="checkbox"
                  checked={selectedProcessing.includes(proc.id)}
                  onChange={(e) => {
                    if (e.target.checked) setSelectedProcessing([...selectedProcessing, proc.id]);
                    else setSelectedProcessing(selectedProcessing.filter(id => id !== proc.id));
                  }}
                  className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className={cn(
                  "text-sm font-bold",
                  selectedProcessing.includes(proc.id) ? "text-indigo-900" : "text-slate-600"
                )}>
                  {proc.name}
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-6">
        <div className={cn(
          "bg-indigo-600 p-8 rounded-3xl shadow-2xl shadow-indigo-200 text-white",
          !isFloating && "sticky top-8"
        )}>
          <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
            <DollarSign className="w-6 h-6" />
            Kết quả tính toán
          </h2>

          <div className="grid grid-cols-1 gap-y-3 mb-6 text-sm">
            <div className="flex justify-between text-indigo-100 pb-2 border-b border-white/10">
              <span>Tiền giấy</span>
              <span className="font-bold text-white text-base">{formatCurrency(calculation.paperCost)}</span>
            </div>
            <div className="flex justify-between text-indigo-100 pb-2 border-b border-white/10">
              <span>Tiền in</span>
              <span className="font-bold text-white text-base">{formatCurrency(calculation.printCost)}</span>
            </div>
            <div className="flex justify-between text-indigo-100 pb-2 border-b border-white/10">
              <span>Gia công</span>
              <span className="font-bold text-white text-base">{formatCurrency(calculation.processingCost)}</span>
            </div>
            <div className="flex justify-between items-center text-indigo-100 pb-2 border-b border-white/10">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span>Thuế VAT:</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  value={vatRate}
                  onChange={(e) => setVatRate(e.target.value === '' ? 0 : Number(e.target.value))}
                  className="w-12 px-1 py-0.5 bg-white/20 border border-white/30 rounded text-xs font-bold text-white text-center focus:outline-none focus:bg-white/30"
                />
                <span className="text-xs">%</span>
                <div className="flex items-center gap-0.5 ml-1">
                  {[0, 8, 10].map(r => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setVatRate(r)}
                      className={`px-1.5 py-0.5 text-[10px] font-bold rounded transition-colors ${vatRate === r ? 'bg-white text-indigo-700' : 'bg-white/20 text-white hover:bg-white/30'}`}
                    >
                      {r}%
                    </button>
                  ))}
                </div>
              </div>
              <span className="font-bold text-white text-base">{formatCurrency(calculation.vat)}</span>
            </div>
          </div>

          <div className="pt-4 border-t border-indigo-400/50 flex justify-between text-indigo-100 mb-6 text-base">
            <span>Tạm tính</span>
            <span className="font-bold text-white text-lg">{formatCurrency(calculation.subtotal)}</span>
          </div>

          <div className="bg-white/10 p-6 rounded-2xl mb-8">
            <p className="text-indigo-100 text-xs mb-2 uppercase tracking-widest font-black">Tổng cộng thanh toán</p>
            <p className="text-4xl font-black">{formatCurrency(calculation.total)}</p>
            <p className="text-indigo-200 text-xs mt-2 italic font-medium">* Đơn giá: {formatCurrency(calculation.unitPrice)} / sản phẩm</p>
          </div>

          <button 
            onClick={() => window.print()}
            className="w-full bg-white text-indigo-600 py-4 rounded-2xl font-black hover:bg-indigo-50 transition-all flex items-center justify-center gap-3 text-base shadow-lg"
          >
            <Printer className="w-5 h-5" />
            In báo giá chi tiết
          </button>
        </div>
      </div>
    </div>
  );

  const settingsContent = (
    <div className={cn(
      "grid gap-6 pb-10",
      isFloating ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"
    )}>
      <div className="space-y-6">
        {/* Print Config */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 space-y-4">
        <h3 className="font-bold text-slate-900 flex items-center gap-2">
          <Settings className="w-4 h-4 text-indigo-600" />
          Cấu hình giá in chung
        </h3>
        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-500 uppercase">Giá in 1 mặt</label>
            <input 
              type="number"
              value={editingConfig.basePrice1Side}
              onChange={(e) => setEditingConfig({ ...editingConfig, basePrice1Side: parseInt(e.target.value) || 0 })}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base font-medium"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-500 uppercase">Giá in 2 mặt</label>
            <input 
              type="number"
              value={editingConfig.basePrice2Sides}
              onChange={(e) => setEditingConfig({ ...editingConfig, basePrice2Sides: parseInt(e.target.value) || 0 })}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base font-medium"
            />
          </div>
        </div>
        <div className="space-y-4">
          <p className="text-sm font-black text-slate-400 uppercase tracking-widest">Giảm giá theo số lượng</p>
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase">Mốc 1 (Số lượng)</label>
              <input type="number" value={editingConfig.tier1Threshold} onChange={(e) => setEditingConfig({ ...editingConfig, tier1Threshold: parseInt(e.target.value) || 0 })} className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base" />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase">Hệ số nhân (VD: 0.85)</label>
              <input type="number" step="0.01" value={editingConfig.tier1Discount} onChange={(e) => setEditingConfig({ ...editingConfig, tier1Discount: parseFloat(e.target.value) || 0 })} className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase">Mốc 2 (Số lượng)</label>
              <input type="number" value={editingConfig.tier2Threshold} onChange={(e) => setEditingConfig({ ...editingConfig, tier2Threshold: parseInt(e.target.value) || 0 })} className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base" />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase">Hệ số nhân (VD: 0.7)</label>
              <input type="number" step="0.01" value={editingConfig.tier2Discount} onChange={(e) => setEditingConfig({ ...editingConfig, tier2Discount: parseFloat(e.target.value) || 0 })} className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase">Mốc 3 (Số lượng)</label>
              <input type="number" value={editingConfig.tier3Threshold} onChange={(e) => setEditingConfig({ ...editingConfig, tier3Threshold: parseInt(e.target.value) || 0 })} className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base" />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase">Hệ số nhân (VD: 0.6)</label>
              <input type="number" step="0.01" value={editingConfig.tier3Discount} onChange={(e) => setEditingConfig({ ...editingConfig, tier3Discount: parseFloat(e.target.value) || 0 })} className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base" />
            </div>
          </div>
          
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest">Thông tin tài khoản nhận tiền</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase">Tên ngân hàng</label>
                <input 
                  type="text" 
                  value={editingConfig.bankName || ''} 
                  onChange={(e) => setEditingConfig({ ...editingConfig, bankName: e.target.value })} 
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base" 
                  placeholder="VD: Vietcombank"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase">Số tài khoản</label>
                <input 
                  type="text" 
                  value={editingConfig.bankAccountNumber || ''} 
                  onChange={(e) => setEditingConfig({ ...editingConfig, bankAccountNumber: e.target.value })} 
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base font-mono" 
                  placeholder="VD: 0123456789"
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <label className="text-xs font-bold text-slate-500 uppercase">Tên chủ tài khoản</label>
                <input 
                  type="text" 
                  value={editingConfig.bankAccountName || ''} 
                  onChange={(e) => setEditingConfig({ ...editingConfig, bankAccountName: e.target.value })} 
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base" 
                  placeholder="VD: NGUYEN VAN A"
                />
              </div>
            </div>
          </div>
        </div>
        <button onClick={handleSaveConfig} className="w-full bg-indigo-600 text-white py-3 rounded-2xl font-black hover:bg-indigo-700 transition-all text-base shadow-lg">
          Lưu cấu hình chung
        </button>
      </div>

      {/* Paper Types */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-5">
        <h3 className="font-bold text-slate-900 flex items-center gap-2">
          <FileText className="w-5 h-5 text-indigo-600" />
          Quản lý loại giấy
        </h3>
        <div className="space-y-3">
          {paperTypes.map(p => (
            <div key={p.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
              {editingPaperId === p.id ? (
                <div className="space-y-3">
                  <input 
                    className="w-full px-3 py-2 text-base border rounded-xl"
                    defaultValue={p.name}
                    id={`edit-paper-name-${p.id}`}
                  />
                  <div className="flex gap-3">
                    <input 
                      type="number"
                      className="flex-1 px-3 py-2 text-base border rounded-xl"
                      defaultValue={p.pricePerA4}
                      id={`edit-paper-price-${p.id}`}
                    />
                    <button 
                      onClick={() => {
                        const name = (document.getElementById(`edit-paper-name-${p.id}`) as HTMLInputElement).value;
                        const price = parseInt((document.getElementById(`edit-paper-price-${p.id}`) as HTMLInputElement).value) || 0;
                        handleUpdatePaperItem(p.id, name, price);
                      }}
                      className="px-4 py-2 bg-indigo-600 text-white text-sm font-black rounded-xl"
                    >
                      Lưu
                    </button>
                    <button 
                      onClick={() => setEditingPaperId(null)}
                      className="px-4 py-2 bg-slate-200 text-slate-600 text-sm font-black rounded-xl"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-base font-bold text-slate-900">{p.name}</p>
                    <p className="text-sm text-slate-500 font-medium">{formatCurrency(p.pricePerA4)} / tờ A4</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setEditingPaperId(p.id)} className="p-2.5 text-slate-400 hover:text-indigo-600 transition-colors bg-white rounded-xl shadow-sm">
                      <Plus className="w-5 h-5 rotate-45" />
                    </button>
                    <button onClick={() => handleDeletePaper(p.id)} className="p-2.5 text-slate-400 hover:text-rose-600 transition-colors bg-white rounded-xl shadow-sm">
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="pt-5 border-t border-slate-100 space-y-4">
          <p className="text-xs font-black text-slate-400 uppercase tracking-widest">Thêm loại giấy mới</p>
          <div className="grid grid-cols-2 gap-3">
            <input 
              placeholder="Tên giấy" 
              value={newPaper.name} 
              onChange={(e) => setNewPaper({ ...newPaper, name: e.target.value })}
              className="px-4 py-3 rounded-xl border border-slate-200 text-base"
            />
            <input 
              type="number" 
              placeholder="Giá / tờ A4" 
              value={newPaper.pricePerA4 || ''} 
              onChange={(e) => setNewPaper({ ...newPaper, pricePerA4: parseInt(e.target.value) || 0 })}
              className="px-4 py-3 rounded-xl border border-slate-200 text-base"
            />
          </div>
          <button onClick={handleAddPaper} className="w-full bg-slate-900 text-white py-3 rounded-2xl font-black hover:bg-slate-800 transition-all text-base flex items-center justify-center gap-3">
            <Plus className="w-5 h-5" /> Thêm giấy mới
          </button>
        </div>
      </div>
    </div>

    <div className="space-y-6">
      {/* Post Processing */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-5">
        <h3 className="font-bold text-slate-900 flex items-center gap-2">
          <Plus className="w-5 h-5 text-indigo-600" />
          Quản lý gia công
        </h3>
        <div className="space-y-3">
          {postProcessing.map(p => (
            <div key={p.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
              {editingProcId === p.id ? (
                <div className="space-y-3">
                  <input 
                    className="w-full px-3 py-2 text-base border rounded-xl"
                    defaultValue={p.name}
                    id={`edit-proc-name-${p.id}`}
                  />
                  <div className="flex gap-3">
                    <input 
                      type="number"
                      className="flex-1 px-3 py-2 text-base border rounded-xl"
                      defaultValue={p.type === 'm2' ? p.pricePerM2 : p.pricePerUnit}
                      id={`edit-proc-price-${p.id}`}
                    />
                    <button 
                      onClick={() => {
                        const name = (document.getElementById(`edit-proc-name-${p.id}`) as HTMLInputElement).value;
                        const price = parseInt((document.getElementById(`edit-proc-price-${p.id}`) as HTMLInputElement).value) || 0;
                        handleUpdateProcItem(p.id, name, p.type === 'm2' ? price : undefined, p.type === 'unit' ? price : undefined);
                      }}
                      className="px-4 py-2 bg-indigo-600 text-white text-sm font-black rounded-xl"
                    >
                      Lưu
                    </button>
                    <button 
                      onClick={() => setEditingProcId(null)}
                      className="px-4 py-2 bg-slate-200 text-slate-600 text-sm font-black rounded-xl"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-base font-bold text-slate-900">{p.name}</p>
                    <p className="text-sm text-slate-500 font-medium">
                      {p.pricePerM2 ? `${formatCurrency(p.pricePerM2)} / m²` : `${formatCurrency(p.pricePerUnit || 0)} / sp`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setEditingProcId(p.id)} className="p-2.5 text-slate-400 hover:text-indigo-600 transition-colors bg-white rounded-xl shadow-sm">
                      <Plus className="w-5 h-5 rotate-45" />
                    </button>
                    <button onClick={() => handleDeleteProc(p.id)} className="p-2.5 text-slate-400 hover:text-rose-600 transition-colors bg-white rounded-xl shadow-sm">
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="pt-5 border-t border-slate-100 space-y-4">
          <p className="text-xs font-black text-slate-400 uppercase tracking-widest">Thêm gia công mới</p>
          <input 
            placeholder="Tên gia công" 
            value={newProc.name} 
            onChange={(e) => setNewProc({ ...newProc, name: e.target.value })}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base"
          />
          <div className="grid grid-cols-2 gap-3">
            <select 
              value={newProc.type} 
              onChange={(e) => setNewProc({ ...newProc, type: e.target.value as 'm2' | 'unit' })}
              className="px-4 py-3 rounded-xl border border-slate-200 text-base"
            >
              <option value="m2">Tính theo m²</option>
              <option value="unit">Tính theo sản phẩm</option>
            </select>
            <input 
              type="number" 
              placeholder="Đơn giá" 
              value={newProc.type === 'm2' ? (newProc.pricePerM2 || '') : (newProc.pricePerUnit || '')} 
              onChange={(e) => {
                const val = parseInt(e.target.value) || 0;
                if (newProc.type === 'm2') setNewProc({ ...newProc, pricePerM2: val });
                else setNewProc({ ...newProc, pricePerUnit: val });
              }}
              className="px-4 py-3 rounded-xl border border-slate-200 text-base"
            />
          </div>
          <button onClick={handleAddProc} className="w-full bg-slate-900 text-white py-3 rounded-2xl font-black hover:bg-slate-800 transition-all text-base flex items-center justify-center gap-3">
            <Plus className="w-5 h-5" /> Thêm gia công mới
          </button>
        </div>
      </div>
    </div>
  </div>
);

  const finalContent = (
    <div className={cn(
      "space-y-6",
      isFloating ? "p-6" : "max-w-6xl mx-auto space-y-8 animate-in fade-in duration-500"
    )}>
      {!isFloating && (
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-black text-slate-900">Tính giá in tự động</h1>
            <p className="text-slate-500 mt-1">Ước tính chi phí sản xuất nhanh chóng</p>
          </div>
          <div className="flex items-center gap-4">
            {userRole === 'admin' && (
              <div className="flex bg-slate-100 p-1 rounded-xl">
                <button 
                  onClick={() => setActiveTab('calc')}
                  className={cn("px-4 py-2 rounded-lg text-sm font-bold transition-all", activeTab === 'calc' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500")}
                >
                  Tính giá
                </button>
                <button 
                  onClick={() => setActiveTab('settings')}
                  className={cn("px-4 py-2 rounded-lg text-sm font-bold transition-all", activeTab === 'settings' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500")}
                >
                  Cài đặt giá
                </button>
              </div>
            )}
            <div className="bg-indigo-50 p-3 rounded-2xl">
              <Calculator className="w-8 h-8 text-indigo-600" />
            </div>
          </div>
        </div>
      )}

      {isFloating && userRole === 'admin' && (
        <div className="flex bg-slate-100 p-1.5 rounded-xl mb-6">
          <button 
            onClick={() => setActiveTab('calc')}
            className={cn("flex-1 py-2 rounded-lg text-sm font-bold transition-all", activeTab === 'calc' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500")}
          >
            Tính giá
          </button>
          <button 
            onClick={() => setActiveTab('settings')}
            className={cn("flex-1 py-2 rounded-lg text-sm font-bold transition-all", activeTab === 'settings' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500")}
          >
            Cài đặt
          </button>
        </div>
      )}

      {activeTab === 'calc' ? calcContent : settingsContent}
    </div>
  );

  if (isFloating) {
    const sidebarWidth = isSidebarOpen ? 288 : 0;
    return (
      <motion.div
        drag
        dragControls={dragControls}
        dragListener={false}
        dragMomentum={false}
        initial={{ opacity: 0, scale: 0.9, x: sidebarWidth + 20, y: 50 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        className="fixed z-[200] bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col"
        style={{ 
          top: '50px', 
          left: `${sidebarWidth + 20}px`,
          width: `${dimensions.width}px`,
          height: `${dimensions.height}px`,
          maxHeight: '90vh',
          maxWidth: `calc(100vw - ${sidebarWidth + 40}px)`
        }}
      >
        <div 
          onPointerDown={(e) => dragControls.start(e)}
          className="bg-slate-900 p-4 flex justify-between items-center cursor-move"
        >
          <div className="flex items-center gap-2 text-white">
            <Calculator className="w-6 h-6 text-indigo-400" />
            <span className="font-black text-base tracking-tight">Tính giá in nhanh</span>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-white/10 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto scrollbar-hide">
          {finalContent}
        </div>
        
        {/* Resize Handle */}
        <div 
          onMouseDown={handleResizeStart}
          className="absolute bottom-0 right-0 w-6 h-6 cursor-nwse-resize flex items-center justify-center group"
        >
          <div className="w-1.5 h-1.5 bg-slate-300 rounded-full group-hover:bg-indigo-500 transition-colors" />
          <div className="absolute bottom-1 right-1 w-3 h-3 border-r-2 border-b-2 border-slate-200 rounded-br-sm group-hover:border-indigo-400 transition-colors" />
        </div>
      </motion.div>
    );
  }

  return finalContent;
};

const UserManagement = ({ users, onUpdateRole, onApprove, onDelete }: { 
  users: UserProfile[], 
  onUpdateRole: (uid: string, role: UserRole) => void, 
  onApprove: (uid: string) => void,
  onDelete: (uid: string) => void
}) => {
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const pendingUsers = users.filter(u => !u.isApproved);
  const approvedUsers = users.filter(u => u.isApproved);

  const handleDelete = (uid: string) => {
    onDelete(uid);
    setConfirmDelete(null);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {confirmDelete && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl border border-slate-100 text-center space-y-6">
            <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center text-rose-600 mx-auto">
              <Trash2 className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-slate-900">Xác nhận xóa?</h3>
              <p className="text-slate-500">
                Bạn có chắc chắn muốn xóa tài khoản này? Hành động này không thể hoàn tác.
              </p>
            </div>
            <div className="flex gap-3">
              <button 
                onClick={() => setConfirmDelete(null)}
                className="flex-1 px-4 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold hover:bg-slate-200 transition-all"
              >
                Hủy
              </button>
              <button 
                onClick={() => handleDelete(confirmDelete)}
                className="flex-1 px-4 py-3 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 transition-all shadow-lg shadow-rose-100"
              >
                Xóa ngay
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-slate-900">Quản lý nhân sự</h1>
        <div className="bg-amber-50 text-amber-700 px-4 py-2 rounded-xl text-sm font-medium border border-amber-100">
          Nhân viên mới cần được Quản trị viên phê duyệt trước khi truy cập hệ thống.
        </div>
      </div>

      {pendingUsers.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-rose-600 flex items-center gap-2">
            <AlertCircle className="w-5 h-5" />
            Yêu cầu phê duyệt ({pendingUsers.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pendingUsers.map(user => (
              <div key={user.uid} className="bg-white p-6 rounded-2xl shadow-sm border-2 border-rose-100 flex flex-col gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center text-rose-600">
                    <UserIcon className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-900 truncate">{user.displayName || user.email}</p>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                  </div>
                </div>
                <button 
                  onClick={() => onApprove(user.uid)}
                  className="w-full bg-rose-600 text-white py-2 rounded-xl font-bold hover:bg-rose-700 transition-all flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Phê duyệt ngay
                </button>
                <button 
                  onClick={() => setConfirmDelete(user.uid)}
                  className="w-full bg-slate-100 text-slate-600 py-2 rounded-xl font-bold hover:bg-slate-200 transition-all flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Từ chối / Xóa
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Nhân viên đã phê duyệt</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {approvedUsers.map(user => (
            <div key={user.uid} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600">
                  <UserIcon className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900 truncate">{user.displayName || user.email}</p>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
              </div>
              <div className="flex items-center justify-between pt-4 border-t border-slate-50">
                <span className={cn(
                  "text-[10px] font-bold px-2 py-0.5 rounded-full uppercase",
                  user.role === 'admin' ? "bg-indigo-100 text-indigo-600" : 
                  user.role === 'production' ? "bg-amber-100 text-amber-600" :
                  "bg-slate-100 text-slate-600"
                )}>
                  {user.role === 'admin' ? 'Quản trị' : user.role === 'production' ? 'Sản xuất' : 'Bán hàng'}
                </span>
                <select 
                  className="text-xs border-none bg-slate-50 rounded-lg px-2 py-1 focus:ring-2 focus:ring-indigo-500"
                  value={user.role}
                  onChange={(e) => onUpdateRole(user.uid, e.target.value as any)}
                >
                  <option value="staff">NV Bán hàng</option>
                  <option value="production">NV Sản xuất</option>
                  <option value="admin">Quản trị viên</option>
                </select>
                <button 
                  onClick={() => setConfirmDelete(user.uid)}
                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                  title="Xóa tài khoản"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isFirebaseBlocked, setIsFirebaseBlocked] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [printOrder, setPrintOrder] = useState<{ order: Order, type: 'quote' | 'delivery' | 'payment_request' } | null>(null);
  const [supplierOrders, setSupplierOrders] = useState<SupplierOrder[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [copiedOrder, setCopiedOrder] = useState<Order | null>(null);
  const [editingSupplierOrder, setEditingSupplierOrder] = useState<SupplierOrder | null>(null);
  const [isSidebarOpen, setSidebarOpen] = useState(true);
  const [isCalculatorOpen, setCalculatorOpen] = useState(false);
  const [isContractsMenuOpen, setContractsMenuOpen] = useState(true);
  
  // Pricing settings
  const [paperTypes, setPaperTypes] = useState<PaperType[]>([]);
  const [postProcessing, setPostProcessing] = useState<PostProcessingType[]>([]);
  const [printConfig, setPrintConfig] = useState<PrintConfig>(DEFAULT_PRINT_CONFIG);

  const navigate = useNavigate();
  const location = useLocation();

  // Clear editing states when navigating away from edit routes to prevent aggressive redirects that reset filters
  useEffect(() => {
    if (!location.pathname.includes('/edit')) {
      setEditingOrder(null);
      setEditingSupplierOrder(null);
    }
    if (location.pathname !== '/orders/new') {
      setCopiedOrder(null);
    }
  }, [location.pathname]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        // Fetch or create profile
        const fetchProfile = async () => {
          try {
            const profileDoc = await getDoc(doc(db, 'users', u.uid));
            const isAdmin = u.email === 'voanhduy1993@gmail.com';
            
            if (profileDoc.exists()) {
              const data = profileDoc.data() as UserProfile;
              // Ensure admin email always has admin role and is approved
              if (isAdmin && (!data.isApproved || data.role !== 'admin')) {
                const updatedProfile = { ...data, isApproved: true, role: 'admin' as const };
                await updateDoc(doc(db, 'users', u.uid), { isApproved: true, role: 'admin' });
                setProfile(updatedProfile);
              } else {
                setProfile(data);
              }
            } else {
              const newProfile: UserProfile = {
                uid: u.uid,
                email: u.email!,
                displayName: u.displayName || '',
                role: isAdmin ? 'admin' : 'staff',
                isApproved: isAdmin,
                createdAt: Timestamp.now()
              };
              await setDoc(doc(db, 'users', u.uid), newProfile);
              setProfile(newProfile);
            }
          } catch (error: any) {
            console.error('Profile fetch error:', error);
            if (error.message.includes('blocked') || error.message.includes('failed to fetch')) {
              setIsFirebaseBlocked(true);
            }
          }
        };
        fetchProfile();
      } else {
        setProfile(null);
      }
      setLoading(false);
    }, (error: any) => {
      console.error('Auth state change error:', error);
      if (error.message.includes('blocked')) setIsFirebaseBlocked(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;

    // Fetch Paper Types
    const unsubPaper = onSnapshot(collection(db, 'settings_paper'), (snapshot) => {
      if (snapshot.empty) {
        // Seed initial data
        DEFAULT_PAPER_TYPES.forEach(p => setDoc(doc(db, 'settings_paper', p.id), p));
      } else {
        setPaperTypes(snapshot.docs.map(d => d.data() as PaperType));
      }
    });

    // Fetch Post Processing
    const unsubProc = onSnapshot(collection(db, 'settings_processing'), (snapshot) => {
      if (snapshot.empty) {
        // Seed initial data
        DEFAULT_POST_PROCESSING.forEach(p => setDoc(doc(db, 'settings_processing', p.id), p));
      } else {
        setPostProcessing(snapshot.docs.map(d => d.data() as PostProcessingType));
      }
    });

    // Fetch Print Config
    const unsubConfig = onSnapshot(doc(db, 'settings_print_config', 'main'), (docSnap) => {
      if (!docSnap.exists()) {
        // Seed initial data
        setDoc(doc(db, 'settings_print_config', 'main'), DEFAULT_PRINT_CONFIG);
      } else {
        const data = docSnap.data() as PrintConfig;
        // If bank info is missing from existing doc, update it with defaults
        if (!data.bankAccountNumber) {
          updateDoc(doc(db, 'settings_print_config', 'main'), {
            bankName: DEFAULT_PRINT_CONFIG.bankName,
            bankAccountName: DEFAULT_PRINT_CONFIG.bankAccountName,
            bankAccountNumber: DEFAULT_PRINT_CONFIG.bankAccountNumber
          });
        }
        setPrintConfig(data);
      }
    });

    return () => {
      unsubPaper();
      unsubProc();
      unsubConfig();
    };
  }, [user]);

  const handleUpdatePaper = async (paper: PaperType, action: 'add' | 'update' | 'delete') => {
    if (profile?.role !== 'admin') return;
    if (action === 'delete') {
      await deleteDoc(doc(db, 'settings_paper', paper.id));
    } else {
      await setDoc(doc(db, 'settings_paper', paper.id), paper);
    }
  };

  const handleUpdateProcessing = async (proc: PostProcessingType, action: 'add' | 'update' | 'delete') => {
    if (profile?.role !== 'admin') return;
    if (action === 'delete') {
      await deleteDoc(doc(db, 'settings_processing', proc.id));
    } else {
      await setDoc(doc(db, 'settings_processing', proc.id), proc);
    }
  };

  const handleUpdatePrintConfig = async (updated: PrintConfig) => {
    if (profile?.role !== 'admin') return;
    await setDoc(doc(db, 'settings_print_config', 'main'), updated);
  };

  useEffect(() => {
    if (!user) return;
    const unsubProfile = onSnapshot(doc(db, 'users', user.uid), (doc) => {
      if (doc.exists()) {
        setProfile(doc.data() as UserProfile);
      }
    });
    return unsubProfile;
  }, [user]);

  useEffect(() => {
    if (!user) return;

    const qOrders = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
    const unsubOrders = onSnapshot(qOrders, (snapshot) => {
      setOrders(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Order)));
    }, (error: any) => {
      console.error('Orders snapshot error:', error);
      if (error.message.includes('blocked')) setIsFirebaseBlocked(true);
    });

    const qLogs = query(collection(db, 'activity_logs'), orderBy('timestamp', 'desc'), limit(50));
    const unsubLogs = onSnapshot(qLogs, (snapshot) => {
      setLogs(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as ActivityLog)));
    }, (error: any) => {
      console.error('Logs snapshot error:', error);
      if (error.message.includes('blocked')) setIsFirebaseBlocked(true);
    });

    const qUsers = query(collection(db, 'users'));
    const unsubUsers = onSnapshot(qUsers, (snapshot) => {
      setUsers(snapshot.docs.map(d => d.data() as UserProfile));
    }, (error: any) => {
      console.error('Users snapshot error:', error);
      if (error.message.includes('blocked')) setIsFirebaseBlocked(true);
    });

    const qSuppliers = query(collection(db, 'supplier_orders'), orderBy('createdAt', 'desc'));
    const unsubSuppliers = onSnapshot(qSuppliers, (snapshot) => {
      setSupplierOrders(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as SupplierOrder)));
    }, (error: any) => {
      console.error('Suppliers snapshot error:', error);
      if (error.message.includes('blocked')) setIsFirebaseBlocked(true);
    });

    const qContracts = query(collection(db, 'contracts'), orderBy('createdAt', 'desc'));
    const unsubContracts = onSnapshot(qContracts, (snapshot) => {
      setContracts(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Contract)));
    }, (error: any) => {
      console.error('Contracts snapshot error:', error);
      if (error.message.includes('blocked')) setIsFirebaseBlocked(true);
    });

    return () => { unsubOrders(); unsubLogs(); unsubUsers(); unsubSuppliers(); unsubContracts(); };
  }, [user, profile]);

  const logActivity = async (action: string, details: string) => {
    if (!user) return;
    const path = 'activity_logs';
    try {
      await addDoc(collection(db, path), {
        userId: user.uid,
        userEmail: user.email,
        action,
        details,
        timestamp: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleSaveOrder = async (data: any) => {
    const path = 'orders';
    try {
      if (editingOrder) {
        // Calculate changes for detailed logging
        const changes: string[] = [];
        if (editingOrder.status !== data.status) {
          changes.push(`trạng thái: ${editingOrder.status} -> ${data.status}`);
        }
        if (editingOrder.paymentStatus !== data.paymentStatus) {
          changes.push(`thanh toán: ${editingOrder.paymentStatus} -> ${data.paymentStatus}`);
          
          // Update paidAt based on paymentStatus transition
          if (data.paymentStatus === 'paid') {
            data.paidAt = serverTimestamp();
          } else {
            data.paidAt = null;
          }
        } else if (data.paymentStatus === 'paid' && !editingOrder.paidAt) {
          // Ensure paidAt is set if it was paid but paidAt was missing
          data.paidAt = serverTimestamp();
        } else {
          // Keep existing paidAt
          data.paidAt = editingOrder.paidAt || null;
        }

        if (editingOrder.paidAmount !== data.paidAmount) {
          changes.push(`số tiền trả: ${formatCurrency(editingOrder.paidAmount)} -> ${formatCurrency(data.paidAmount)}`);
        }
        if (editingOrder.totalAmount !== data.totalAmount) {
          changes.push(`tổng tiền: ${formatCurrency(editingOrder.totalAmount)} -> ${formatCurrency(data.totalAmount)}`);
        }
        if (editingOrder.vatInvoiceCode !== data.vatInvoiceCode) {
          changes.push(`mã VAT: ${editingOrder.vatInvoiceCode || 'trống'} -> ${data.vatInvoiceCode || 'trống'}`);
        }
        if (editingOrder.vatInvoiceDate !== data.vatInvoiceDate) {
          changes.push(`ngày VAT: ${editingOrder.vatInvoiceDate || 'trống'} -> ${data.vatInvoiceDate || 'trống'}`);
        }

        // Track production note changes
        data.items.forEach((item: any, index: number) => {
          const oldItem = editingOrder.items?.[index];
          const oldNote = oldItem?.productionNote || '';
          const newNote = item.productionNote || '';
          
          if (oldNote !== newNote) {
            const itemName = item.name || `Sản phẩm ${index + 1}`;
            changes.push(`Ghi chú sản xuất ${itemName}: "${oldNote || 'trống'}" -> "${newNote || 'trống'}"`);
          }
        });

        const details = changes.length > 0 
          ? `Đơn hàng ${editingOrder.id} (${data.customerName}). Thay đổi: ${changes.join(', ')}`
          : `Đơn hàng ${editingOrder.id} (${data.customerName}). Không có thay đổi lớn.`;

        // If production role, only update status, items and updatedAt to comply with security rules
        if (profile?.role === 'production') {
          await updateDoc(doc(db, path, editingOrder.id), {
            status: data.status,
            items: data.items,
            updatedAt: serverTimestamp()
          });
        } else {
          await updateDoc(doc(db, path, editingOrder.id), data);
        }
        
        await logActivity('cập nhật đơn hàng', details);
      } else {
        // Generate orderCode: AVP-aabbcccc
        const now = new Date();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const year = String(now.getFullYear()).slice(-2);
        const sequence = String(orders.length + 1).padStart(4, '0');
        const orderCode = `AVP-${month}${year}${sequence}`;

        const finalData = {
          ...data,
          orderCode,
          createdBy: user?.uid,
          createdAt: serverTimestamp(),
          paidAt: data.paymentStatus === 'paid' ? serverTimestamp() : null
        };

        const docRef = await addDoc(collection(db, path), finalData);
        await logActivity('tạo đơn hàng mới', `Đơn hàng mới ${orderCode} cho ${data.customerName}`);
      }
      navigate(-1);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    const path = 'orders';
    try {
      const order = orders.find(o => o.id === orderId);
      if (!order) return;

      await deleteDoc(doc(db, path, orderId));
      await logActivity('xóa đơn hàng', `Xóa đơn hàng ${order.orderCode || orderId} của ${order.customerName}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSaveSupplierOrder = async (data: any) => {
    const path = 'supplier_orders';
    try {
      if (editingSupplierOrder) {
        // Update paidAt based on paymentStatus transition
        if (data.paymentStatus === 'paid' && editingSupplierOrder.paymentStatus !== 'paid') {
          data.paidAt = serverTimestamp();
        } else if (data.paymentStatus !== 'paid') {
          data.paidAt = null;
        } else {
          data.paidAt = editingSupplierOrder.paidAt || null;
        }

        await updateDoc(doc(db, path, editingSupplierOrder.id), data);
        await logActivity('cập nhật đơn mua', `Cập nhật đơn mua từ ${data.supplierName}`);
      } else {
        await addDoc(collection(db, path), {
          ...data,
          createdBy: user?.uid,
          createdAt: serverTimestamp(),
          paidAt: data.paymentStatus === 'paid' ? serverTimestamp() : null
        });
        await logActivity('tạo đơn mua mới', `Tạo đơn mua mới từ ${data.supplierName}`);
      }
      navigate(-1);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleDeleteSupplierOrder = async (id: string) => {
    const path = 'supplier_orders';
    try {
      const order = supplierOrders.find(o => o.id === id);
      await deleteDoc(doc(db, path, id));
      await logActivity('xóa đơn mua', `Xóa đơn mua từ ${order?.supplierName || id}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleSaveContract = async (
    contractData: Omit<Contract, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>,
    existingId?: string
  ) => {
    const path = 'contracts';
    try {
      if (existingId) {
        const existing = contracts.find(c => c.id === existingId);
        await updateDoc(doc(db, path, existingId), {
          ...contractData,
          createdBy: existing?.createdBy || user?.uid,
          updatedAt: serverTimestamp(),
        });
        await logActivity(
          'cập nhật hợp đồng',
          `Cập nhật ${contractData.contractType === 'principle' ? 'Hợp đồng Nguyên tắc' : 'Hợp đồng in ấn'} số ${contractData.contractNumber} (${contractData.partyAName})`
        );
        return existingId;
      } else {
        const docRef = await addDoc(collection(db, path), {
          ...contractData,
          createdBy: user?.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logActivity(
          'tạo hợp đồng mới',
          `Tạo ${contractData.contractType === 'principle' ? 'Hợp đồng Nguyên tắc' : 'Hợp đồng in ấn'} số ${contractData.contractNumber} (${contractData.partyAName})`
        );
        return docRef.id;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleDeleteContract = async (contractId: string) => {
    const path = 'contracts';
    try {
      const target = contracts.find(c => c.id === contractId);
      await deleteDoc(doc(db, path, contractId));
      await logActivity('xóa hợp đồng', `Xóa hợp đồng ${target?.contractNumber || contractId} (${target?.partyAName || ''})`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleUpdateUserRole = async (uid: string, role: UserRole) => {
    const path = 'users';
    try {
      await updateDoc(doc(db, path, uid), { role });
      await logActivity('cập nhật quyền hạn', `Thay đổi quyền của người dùng ${uid} thành ${role}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleApproveUser = async (uid: string) => {
    const path = 'users';
    try {
      await updateDoc(doc(db, path, uid), { isApproved: true });
      await logActivity('phê duyệt nhân viên', `Phê duyệt tài khoản nhân viên ${uid}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleDeleteUser = async (uid: string) => {
    if (uid === user?.uid) {
      alert("Bạn không thể tự xóa tài khoản của chính mình!");
      return;
    }
    
    const path = 'users';
    try {
      const userToDelete = users.find(u => u.uid === uid);
      const userEmail = userToDelete?.email || uid;
      
      const { deleteDoc } = await import('firebase/firestore');
      await deleteDoc(doc(db, path, uid));
      
      await logActivity('xóa nhân viên', `Đã xóa tài khoản nhân viên: ${userEmail}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md w-full bg-white p-10 rounded-3xl shadow-2xl text-center space-y-8 animate-in zoom-in-95 duration-500">
          <div className="w-20 h-20 bg-indigo-600 rounded-3xl flex items-center justify-center mx-auto shadow-xl shadow-indigo-100 rotate-3">
            <Printer className="w-10 h-10 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-slate-900">PrintManager Pro</h1>
            <p className="text-slate-500 mt-2">Đăng nhập để quản lý hệ thống in ấn của bạn.</p>
          </div>
          <button 
            onClick={loginWithGoogle}
            className="w-full flex items-center justify-center gap-3 bg-slate-900 text-white py-4 rounded-2xl font-bold hover:bg-slate-800 transition-all shadow-lg"
          >
            <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
            Đăng nhập với Google
          </button>
          <p className="text-xs text-slate-400">Bằng cách đăng nhập, bạn đồng ý với các điều khoản dịch vụ của chúng tôi.</p>
        </div>
      </div>
    );
  }

  if (!profile?.isApproved) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white p-8 rounded-3xl shadow-xl border border-slate-100 text-center space-y-6">
          <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center text-amber-500 mx-auto">
            <Clock className="w-10 h-10" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-slate-900">Chờ phê duyệt</h1>
            <p className="text-slate-500">
              Tài khoản của bạn ({user.email}) đã được tạo thành công nhưng đang chờ Quản trị viên phê duyệt.
            </p>
          </div>
          <div className="bg-slate-50 p-4 rounded-2xl text-sm text-slate-600 text-left">
            <p className="font-bold mb-1">Bạn cần làm gì?</p>
            <p>Vui lòng liên hệ với Quản trị viên hệ thống để được kích hoạt tài khoản. Bạn sẽ tự động được chuyển vào hệ thống sau khi được phê duyệt.</p>
          </div>
          <button 
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 text-slate-500 hover:text-rose-600 font-medium transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-slate-50 flex">
        {isFirebaseBlocked && (
          <div className="fixed top-0 left-0 right-0 bg-rose-500 text-white p-2 text-center text-sm font-bold animate-pulse z-[9999]">
            Cảnh báo: Kết nối tới cơ sở dữ liệu bị chặn. Vui lòng tắt trình chặn quảng cáo (Ad-blocker) để ứng dụng hoạt động bình thường.
          </div>
        )}
          {/* Sidebar */}
          <aside className={cn(
            "fixed inset-y-0 left-0 z-50 w-72 bg-white border-r border-slate-100 transition-transform duration-300 lg:relative lg:translate-x-0 print:hidden",
            !isSidebarOpen && "-translate-x-full"
          )}>
            <div className="h-full flex flex-col p-6">
              <div className="flex items-center gap-3 mb-10 px-2">
                <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-100">
                  <Printer className="w-6 h-6 text-white" />
                </div>
                <span className="text-xl font-bold text-slate-900">PrintManager</span>
              </div>

              <nav className="flex-1 space-y-2">
                {profile?.role === 'admin' && (
                  <SidebarItem to="/" icon={LayoutDashboard} label="Tổng quan" active={location.pathname === '/'} />
                )}
                <SidebarItem to="/orders" icon={FileText} label="Đơn hàng" active={location.pathname === '/orders'} />
                
                {profile?.role !== 'production' && (
                  <>
                    <SidebarItem to="/orders/new" icon={Plus} label="Tạo đơn hàng" active={location.pathname === '/orders/new'} />
                    <SidebarItem to="/payment-request" icon={CreditCard} label="Đề nghị thanh toán" active={location.pathname === '/payment-request'} />
                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() => setContractsMenuOpen(!isContractsMenuOpen)}
                        className={cn(
                          "w-full flex items-center justify-between px-4 py-3 rounded-lg transition-all duration-200 group cursor-pointer",
                          location.pathname.startsWith('/contracts')
                            ? "bg-indigo-600 text-white shadow-lg shadow-indigo-200"
                            : "text-slate-600 hover:bg-slate-100 hover:text-indigo-600"
                        )}
                      >
                        <span className="flex items-center gap-3">
                          <ScrollText
                            className={cn(
                              "w-5 h-5",
                              location.pathname.startsWith('/contracts') ? "text-white" : "text-slate-400 group-hover:text-indigo-600"
                            )}
                          />
                          <span className="font-medium">Hợp đồng</span>
                        </span>
                        <ChevronDown
                          className={cn(
                            "w-4 h-4 transition-transform duration-200",
                            isContractsMenuOpen ? "rotate-180" : "",
                            location.pathname.startsWith('/contracts') ? "text-white" : "text-slate-400"
                          )}
                        />
                      </button>

                      {isContractsMenuOpen && (
                        <div className="pl-9 pr-2 space-y-1">
                          <Link
                            to="/contracts?type=principle"
                            className={cn(
                              "block px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                              location.pathname === '/contracts' && (!location.search.includes('type=printing'))
                                ? "bg-indigo-50 text-indigo-700 font-semibold"
                                : "text-slate-600 hover:bg-slate-100 hover:text-indigo-600"
                            )}
                          >
                            Hợp đồng Nguyên tắc
                          </Link>
                          <Link
                            to="/contracts?type=printing"
                            className={cn(
                              "block px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                              location.pathname === '/contracts' && location.search.includes('type=printing')
                                ? "bg-indigo-50 text-indigo-700 font-semibold"
                                : "text-slate-600 hover:bg-slate-100 hover:text-indigo-600"
                            )}
                          >
                            Hợp đồng in ấn
                          </Link>
                        </div>
                      )}
                    </div>
                    <SidebarItem icon={Calculator} label="Tính giá in" onClick={() => setCalculatorOpen(!isCalculatorOpen)} />
                    <SidebarItem to="/suppliers" icon={Truck} label="Nhà cung cấp" active={location.pathname.startsWith('/suppliers')} />
                  </>
                )}

                {profile?.role === 'admin' && (
                  <>
                    <SidebarItem to="/logs" icon={History} label="Lịch sử" active={location.pathname === '/logs'} />
                    <SidebarItem to="/users" icon={Users} label="Nhân sự" active={location.pathname === '/users'} />
                  </>
                )}
              </nav>

              <div className="pt-6 border-t border-slate-100">
                <div className="flex items-center gap-3 px-2 mb-6">
                  <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
                    <UserIcon className="w-5 h-5 text-slate-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{profile?.displayName || user.email}</p>
                    <p className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">
                      {profile?.role === 'admin' ? 'Quản trị' : profile?.role === 'production' ? 'Sản xuất' : 'Bán hàng'}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={logout}
                  className="w-full flex items-center gap-3 px-4 py-3 text-slate-600 hover:bg-rose-50 hover:text-rose-600 rounded-lg transition-all"
                >
                  <LogOut className="w-5 h-5" />
                  <span className="font-medium">Đăng xuất</span>
                </button>
              </div>
            </div>
          </aside>

          {/* Main Content */}
          <main className="flex-1 min-w-0 overflow-hidden print:overflow-visible">
            <header className="h-16 bg-white border-b border-slate-100 flex items-center justify-between px-8 lg:hidden print:hidden">
              <button onClick={() => setSidebarOpen(!isSidebarOpen)} className="p-2 hover:bg-slate-100 rounded-lg">
                {isSidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
              <span className="font-bold text-slate-900">PrintManager</span>
              <div className="w-10" />
            </header>

            <div className="p-8 max-w-[1600px] mx-auto h-[calc(100vh-4rem)] lg:h-screen overflow-y-auto scrollbar-hide print:h-auto print:overflow-visible print:p-0">
              <Routes>
                <Route path="/" element={
                  profile?.role === 'admin' ? <Dashboard orders={orders} supplierOrders={supplierOrders} userRole={profile?.role} users={users} /> : 
                  profile?.role === 'production' ? <Navigate to="/orders" /> : <Navigate to="/orders/new" />
                } />
                <Route path="/orders" element={
                  <OrderList 
                    orders={orders} 
                    onEdit={(o) => { setEditingOrder(o); navigate('/orders/edit'); }} 
                    onDelete={handleDeleteOrder}
                    userRole={profile?.role}
                    users={users}
                    onPrint={(order, type) => setPrintOrder({ order, type })}
                  />
                } />
                <Route path="/orders/new" element={
                  profile?.role === 'production' ? <Navigate to="/orders" /> :
                  <OrderForm 
                    key={copiedOrder ? `copy-${copiedOrder.id}` : 'new-order'}
                    orders={orders} 
                    initialOrder={copiedOrder ? {
                      ...copiedOrder,
                      status: 'quote',
                      paymentStatus: 'unpaid',
                      paidAmount: 0,
                      vatInvoiceCode: '',
                      vatInvoiceDate: '',
                    } as any : undefined}
                    onSave={(data) => {
                      handleSaveOrder(data);
                      setCopiedOrder(null);
                    }} 
                    onCancel={() => {
                      setCopiedOrder(null);
                      navigate(-1);
                    }} 
                    userRole={profile?.role} 
                    onPrint={(order, type) => setPrintOrder({ order, type })} 
                  />
                } />
                <Route path="/orders/edit" element={
                  <OrderForm 
                    key={editingOrder ? `edit-${editingOrder.id}` : 'edit-order'}
                    orders={orders} 
                    initialOrder={editingOrder || undefined} 
                    onSave={handleSaveOrder} 
                    onCancel={() => navigate(-1)} 
                    userRole={profile?.role} 
                    onPrint={(order, type) => setPrintOrder({ order, type })} 
                    onCopy={(o) => { setCopiedOrder(o); navigate('/orders/new'); }}
                  />
                } />
                <Route path="/payment-request" element={
                  profile?.role === 'production' ? <Navigate to="/orders" /> :
                  <PaymentRequestTool orders={orders} onPrint={(order, type) => setPrintOrder({ order, type })} />
                } />
                <Route path="/contracts" element={
                  profile?.role === 'production' ? <Navigate to="/orders" /> :
                  <ContractsPage
                    orders={orders}
                    contracts={contracts}
                    printConfig={printConfig}
                    userRole={profile?.role}
                    onSaveContract={handleSaveContract}
                    onDeleteContract={handleDeleteContract}
                  />
                } />
                <Route path="/suppliers" element={
                  profile?.role === 'production' ? <Navigate to="/orders" /> :
                  <SupplierOrderList 
                    orders={supplierOrders} 
                    onEdit={(o) => { setEditingSupplierOrder(o); navigate('/suppliers/edit'); }} 
                    onDelete={handleDeleteSupplierOrder}
                    userRole={profile?.role}
                    users={users}
                  />
                } />
                <Route path="/suppliers/new" element={
                  profile?.role === 'production' ? <Navigate to="/orders" /> :
                  <SupplierOrderForm supplierOrders={supplierOrders} onSave={handleSaveSupplierOrder} onCancel={() => navigate(-1)} userRole={profile?.role} />
                } />
                <Route path="/suppliers/edit" element={
                  <SupplierOrderForm supplierOrders={supplierOrders} initialOrder={editingSupplierOrder || undefined} onSave={handleSaveSupplierOrder} onCancel={() => navigate(-1)} userRole={profile?.role} />
                } />
                <Route path="/logs" element={
                  profile?.role === 'admin' ? <ActivityLogs logs={logs} /> : <Navigate to="/orders/new" />
                } />
                {profile?.role === 'admin' && (
                  <Route path="/users" element={<UserManagement users={users} onUpdateRole={handleUpdateUserRole} onApprove={handleApproveUser} onDelete={handleDeleteUser} />} />
                )}
                <Route path="*" element={<Navigate to="/" />} />
              </Routes>
            </div>
          </main>
        </div>
        <AnimatePresence>
          {isCalculatorOpen && (
            <PriceCalculator 
              isFloating 
              onClose={() => setCalculatorOpen(false)} 
              userRole={profile?.role}
              paperTypes={paperTypes}
              postProcessing={postProcessing}
              printConfig={printConfig}
              onUpdatePaper={handleUpdatePaper}
              onUpdateProcessing={handleUpdateProcessing}
              onUpdateConfig={handleUpdatePrintConfig}
              isSidebarOpen={isSidebarOpen}
            />
          )}
          {printOrder && (
            <PrintModal 
              order={printOrder.order} 
              type={printOrder.type} 
              onClose={() => setPrintOrder(null)} 
              printConfig={printConfig}
            />
          )}
        </AnimatePresence>
      </ErrorBoundary>
  );
}
