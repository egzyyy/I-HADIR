import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Calendar, Download, Filter, Users, FileText, BarChart3, Eye, AlertCircle, ArrowUpDown, ArrowUp, ArrowDown, Briefcase, X } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import axios from 'axios';
import DashboardLayout from '../../Layouts/DashboardLayout';
import { ExportButtons } from '../../Components/dashboard/ExportButtons';
import { CircularProgressBar } from '../../Components/dashboard/CircularProgressBar';
import { formatStandardDate } from '@/utils/dateFormatters';
import { useAuth } from '../../contexts/AuthContext';

// PAGINATION
import { usePagination } from '../../utils/usePagination';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '../../Components/ui/pagination';

// IMPORT LOGO
import { printLogoHeader, printLogoCss } from '../../lib/branding';

axios.defaults.headers.common['X-Requested-With'] = 'XMLHttpRequest';

// ─── Shared types ─────────────────────────────────────────────────────────────
type Classroom = { classroom_id: number; name: string };
type ReportRow = { student_id: number; name: string; class: string; date: string; status: string; check_in: string; check_out: string };
type Stats = { present: number; late: number; absent: number; total: number };
type SummaryRow = { classroom_id: number; class_name: string; teacher: string; total_students: number; present: number; present_pct: number; absent: number; absent_pct: number };
type SortDirection = 'asc' | 'desc';
type AttendanceSortColumn = 'name' | 'date' | 'check_in' | 'check_out' | null;
type InfographicSortColumn = 'name' | 'date' | 'check_in' | 'check_out' | 'present' | 'work_order' | 'late' | 'absent' | 'rate' | null;
type SummarySortColumn = 'class_name' | 'teacher' | 'total_students' | 'present' | 'present_pct' | 'absent' | 'absent_pct' | null;

// ─── Shared sort helpers ──────────────────────────────────────────────────────
function parseDateValue(d: string | null | undefined): number {
  if (!d || d === '-') return -1;
  const trimmed = d.trim();
  const dmy = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])).getTime();
  const parsed = Date.parse(trimmed);
  return isNaN(parsed) ? -1 : parsed;
}

function parseTimeValue(t: string | null | undefined): number {
  if (!t || t === '-') return -1;
  const match = t.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return -1;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const seconds = match[3] ? parseInt(match[3], 10) : 0;
  const period = match[4]?.toUpperCase();
  if (period === 'PM' && hours < 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return hours * 3600 + minutes * 60 + seconds;
}

function compareNullableNumbers(a: number, b: number, dir: SortDirection): number {
  if (a === -1 && b === -1) return 0;
  if (a === -1) return 1;
  if (b === -1) return -1;
  return dir === 'asc' ? a - b : b - a;
}

const SortIcon = ({ active, direction }: { active: boolean; direction: SortDirection }) => {
  if (!active) return <ArrowUpDown size={14} className="text-gray-300 ml-1 inline-block" />;
  return direction === 'asc'
    ? <ArrowUp size={14} className="text-[#2f4fa8] ml-1 inline-block" />
    : <ArrowDown size={14} className="text-[#2f4fa8] ml-1 inline-block" />;
};

// ─── Shared hooks / helpers ───────────────────────────────────────────────────
function useClasses() {
  const [classes, setClasses] = useState<Classroom[]>([]);
  useEffect(() => {
    axios.get('/api/reports/classes').then(r => setClasses(r.data.data ?? [])).catch(() => { });
  }, []);
  return classes;
}

const statusBadge = (status: string) => {
  if (status === 'present') return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-700">Present</span>;
  if (status === 'late') return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-yellow-100 text-yellow-700">Late</span>;
  if (status === 'not_in') return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-500">Not In</span>;
  return <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700">Absent</span>;
};

// Teal tag shown next to "Present" when the day was credited by a teacher's work order.
const WorkOrderTag = ({ row }: { row: any }) => {
  const [open, setOpen] = useState(false);
  if (!row?.work_order_id) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Credited by a work order. Click for details."
        className="ml-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-700 border border-teal-100 hover:bg-teal-100 transition-colors align-middle"
      >
        <Briefcase size={11} /> Work Order
      </button>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40" onClick={() => setOpen(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md text-left" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h3 className="font-bold text-gray-800 flex items-center gap-2"><Briefcase size={16} className="text-teal-600" /> Work Order #{row.work_order_id}</h3>
              <button onClick={() => setOpen(false)} className="p-1 rounded-lg text-gray-400 hover:bg-gray-100"><X size={18} /></button>
            </div>
            <div className="px-5 py-4 space-y-3 text-sm">
              <p className="text-xs text-teal-800 bg-teal-50 border border-teal-100 rounded-lg px-3 py-2">
                <b>{row.name}</b> was away on this work order, so this school day counts as <b>present</b>.
              </p>
              {[
                ['Description', row.work_order],
                ['Location', row.work_order_location],
                ['Dates', row.work_order_dates],
                ['Submitted by', row.work_order_by],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">{label}</p>
                  <p className="text-gray-800 font-medium whitespace-pre-line break-words">{value || '-'}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

const workOrderText = (row: any) =>
  row?.work_order_id ? `Work Order #${row.work_order_id}: ${row.work_order ?? ''}${row.work_order_location ? ` @ ${row.work_order_location}` : ''}` : '-';

function exportCSV(rows: any[], filename: string) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const csv = [keys.join(','), ...rows.map(r => keys.map(k => `"${r[k] ?? ''}"`).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = filename + '.csv';
  a.click();
}

function exportCopy(rows: any[]) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const text = [keys.join('\t'), ...rows.map(r => keys.map(k => r[k] ?? '').join('\t'))].join('\n');
  navigator.clipboard.writeText(text).then(() => alert("Table copied to clipboard!")).catch(() => { });
}

// ─── STANDARDIZED PDF / PRINT HELPER ─────────────────────────────────────────
function generateStandardPDF(title: string, theadHtml: string, tbodyHtml: string, logoSrc: string | null) {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>${title}</title>
      <style>
        @page { margin: 15mm; size: A4 landscape; }
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; font-size: 11px; color: #333; margin: 0; padding: 0; }
        
        /* Standard Header Styling */
        .header-container { text-align: center; margin-bottom: 30px; padding-bottom: 20px; border-bottom: 3px solid #2f4fa8; }
        ${printLogoCss}
        .report-title { color: #2f4fa8; font-size: 24px; font-weight: 900; margin: 0; text-transform: uppercase; letter-spacing: 1.5px; }
        .report-meta { color: #6b7280; font-size: 11px; margin-top: 8px; font-weight: bold; text-transform: uppercase; }
        
        /* Table Styling */
        table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 10px; }
        th, td { padding: 10px 8px; border-bottom: 1px solid #e5e7eb; }
        
        /* Enforce colors in print */
        th { 
          background-color: #2f4fa8 !important; 
          color: white !important; 
          font-weight: bold; 
          text-align: center; 
          -webkit-print-color-adjust: exact; 
          print-color-adjust: exact; 
        }
        th:nth-child(2) { text-align: left; } /* Align Name to left */
        
        tr:nth-child(even) { 
          background-color: #f9fafb !important; 
          -webkit-print-color-adjust: exact; 
          print-color-adjust: exact; 
        }
      </style>
    </head>
    <body>
      <div class="header-container">
        ${printLogoHeader(logoSrc)}
        <h1 class="report-title">${title}</h1>
        <p class="report-meta">Generated on: ${new Date().toLocaleString('en-MY')} &nbsp;&bull;&nbsp; I-HADIR System</p>
      </div>
      
      <table>
        <thead>${theadHtml}</thead>
        <tbody>${tbodyHtml}</tbody>
      </table>

      <script>
        window.onload = function() {
          setTimeout(function() {
            window.print();
          }, 300);
        }
      </script>
    </body>
    </html>
  `;

  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
  }
}

// ─── Shared Components ───────────────────────────────────────────────────────
const MonthTabs = ({ activeMonth, onMonthChange, isLoading }: { activeMonth: number, onMonthChange: (m: number) => void, isLoading: boolean }) => (
  <div className="flex gap-1 mb-4 overflow-x-auto pb-2 scrollbar-hide w-full">
    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((month) => (
      <button
        key={month}
        onClick={() => onMonthChange(month)}
        disabled={isLoading}
        className={`w-8 h-8 flex items-center justify-center rounded-full text-xs font-bold transition-all flex-shrink-0 ${activeMonth === month
          ? 'bg-role text-white shadow-md transform scale-110'
          : 'bg-white text-gray-400 hover:bg-gray-100 border border-gray-100'
          } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        {month}
      </button>
    ))}
  </div>
);


// ─── 1. Daily Attendance Report ─────────────────────────────────────────────
const AttendanceReport = () => {
  const classes = useClasses();
  const [activeTab, setActiveTab] = useState('student');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [sortColumn, setSortColumn] = useState<AttendanceSortColumn>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const { role } = useAuth();
  const canSeeStaffAndTeacher = role === 'Admin' || role === 'Security';

  // Clear data when tab changes
  useEffect(() => {
    setRows([]);
    setStats(null);
    setSubmitted(false);
    setSortColumn(null);
  }, [activeTab]);

  const handleSubmit = async () => {
    if (!selectedDate) return;
    setLoading(true); setSubmitted(true);
    try {
      const params: any = {
        date: selectedDate,
        type: activeTab
      };
      if (activeTab === 'student' && selectedClass) params.classroom_id = selectedClass;

      const r = await axios.get('/api/reports/attendance', { params });
      setRows(r.data.data ?? []);
      setStats(r.data.stats ?? null);
    } catch { setRows([]); setStats(null); }
    finally { setLoading(false); }
  };

  const filtered = rows.filter(r => {
    const matchesSearch = r.name.toLowerCase().includes(search.toLowerCase()) || r.class.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' ? true : r.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const sorted = useMemo(() => {
    if (!sortColumn) return filtered;
    return [...filtered].sort((a, b) => {
      if (sortColumn === 'name') {
        const cmp = (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
        return sortDirection === 'asc' ? cmp : -cmp;
      }
      if (sortColumn === 'date') {
        return compareNullableNumbers(parseDateValue(a.date), parseDateValue(b.date), sortDirection);
      }
      if (sortColumn === 'check_in') {
        return compareNullableNumbers(parseTimeValue(a.check_in), parseTimeValue(b.check_in), sortDirection);
      }
      if (sortColumn === 'check_out') {
        return compareNullableNumbers(parseTimeValue(a.check_out), parseTimeValue(b.check_out), sortDirection);
      }
      return 0;
    });
  }, [filtered, sortColumn, sortDirection]);

  const { currentPage, setCurrentPage, totalPages, startIndex, endIndex, currentData, totalItems } = usePagination(sorted, 20);

  const handleSort = (column: Exclude<AttendanceSortColumn, null>) => {
    if (sortColumn === column) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const handleExportPDF = () => {
    if (sorted.length === 0) return;
    const isStudent = activeTab === 'student';
    const roleLabel = isStudent ? 'Class' : activeTab === 'teacher' ? 'Teacher Type' : 'Staff Type';
    const title = `${activeTab} Daily Attendance (${formatStandardDate(selectedDate)})`;

    const theadHtml = `
      <tr>
        <th style="width:5%">No</th>
        <th style="width:25%">Name</th>
        <th style="width:15%">${roleLabel}</th>
        <th style="width:15%">Date</th>
        <th style="width:10%">Attendance</th>
        <th style="width:10%">Time In</th>
        <th style="width:10%">Time Out</th>
        <th style="width:10%">Reason</th>
      </tr>
    `;

    const tbodyHtml = sorted.map((row, i) => `
      <tr>
        <td style="text-align:center">${i + 1}</td>
        <td style="font-weight:bold">${row.name}</td>
        <td style="text-align:center">${row.class}</td>
        <td style="text-align:center">${formatStandardDate(row.date)}</td>
        <td style="text-align:center">${row.status.toUpperCase()}</td>
        <td style="text-align:center">${row.check_in}</td>
        <td style="text-align:center">${row.check_out}</td>
        <td style="text-align:center">${workOrderText(row)}</td>
      </tr>
    `).join('');

    generateStandardPDF(title, theadHtml, tbodyHtml, null);
  };

  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-full mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-role">Daily Attendance</h2>
          <p className="text-gray-500 text-sm mt-1">View and manage attendance records and daily statistics.</p>
        </div>

        <div className="bg-white p-1 rounded-lg border border-gray-200 shadow-sm flex">
          {['Student', 'Teacher', 'Staff'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab.toLowerCase())}
              className={`px-4 py-2 rounded-md text-sm font-semibold transition-all ${activeTab === tab.toLowerCase() ? 'bg-role text-white shadow-md' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-8">
        <div className="p-8">
          <h3 className="text-lg font-bold text-role mb-6">Filter Settings</h3>
          <div className="flex flex-col md:flex-row justify-between items-end gap-6">
            <div className="flex flex-col md:flex-row gap-6 items-end flex-1 w-full">
              <div className="w-full md:w-64 space-y-2">
                <label className="block text-sm font-bold text-role"><span className="text-[#c53336] mr-1">*</span> Date</label>
                <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="w-full px-4 py-2.5 rounded-lg bg-gray-50 border border-gray-200 focus:border-role focus:ring-2 focus:ring-role/10 outline-none transition-all text-gray-700" />
              </div>
              {activeTab === 'student' && (
                <div className="w-full md:w-64 space-y-2">
                  <label className="block text-sm font-bold text-role">Class Filter</label>
                  <div className="relative">
                    <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} className="w-full px-4 py-2.5 rounded-lg bg-gray-50 border border-gray-200 focus:border-role focus:ring-2 focus:ring-role/10 outline-none transition-all appearance-none text-gray-700 cursor-pointer">
                      {canSeeStaffAndTeacher ? (
                        <option value="">All Classes</option>
                      ) : (
                        <option value="">All Manageable Classes</option>
                      )}
                      {classes.map(c => <option key={c.classroom_id} value={c.classroom_id}>{c.name}</option>)}
                    </select>
                  </div>
                </div>
              )}
            </div>
            <div className="w-full md:w-auto">
              <button onClick={handleSubmit} disabled={loading || !selectedDate} className="w-full md:w-auto bg-role hover:bg-role-dark text-white px-10 py-2.5 rounded-lg font-bold shadow-lg shadow-role/20 transition-all transform active:scale-95 disabled:opacity-50">
                {loading ? 'Loading...' : 'Generate Report'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col p-6 items-center justify-center">
            <Users size={32} className="text-role mb-2" />
            <p className="text-3xl font-bold text-role">{stats.total}</p>
            <p className="text-xs text-gray-500 uppercase tracking-wider font-bold">Total Expected</p>
          </div>
          <div className="bg-role rounded-xl shadow-sm p-6 flex flex-col items-center justify-center text-white">
            <p className="text-4xl font-bold mb-1">{stats.present}</p>
            <p className="text-sm font-medium opacity-90">Total Present</p>
          </div>
          <div className="bg-yellow-500 rounded-xl shadow-sm p-6 flex flex-col items-center justify-center text-white">
            <p className="text-4xl font-bold mb-1">{stats.late}</p>
            <p className="text-sm font-medium opacity-90">Total Late</p>
          </div>
          <div className="bg-[#c53336] rounded-xl shadow-sm p-6 flex flex-col items-center justify-center text-white">
            <p className="text-4xl font-bold mb-1">{stats.absent}</p>
            <p className="text-sm font-medium opacity-90">Total Absent</p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-8">
        <div className="p-6 border-b border-gray-100">
          <p className="text-role font-bold text-lg capitalize">{activeTab} Attendance List</p>
        </div>

        <div className="p-6">
          <div className="flex flex-col xl:flex-row justify-between items-center gap-4 mb-6">
            <ExportButtons
              onCopy={() => exportCopy(sorted)}
              onExportCSV={() => exportCSV(sorted, 'attendance')}
              onExportExcel={() => exportCSV(sorted, 'attendance')}
              onExportPDF={handleExportPDF}
              onPrint={handleExportPDF}
            />

            <div className="flex flex-col sm:flex-row items-center gap-3 w-full xl:w-auto">
              {/* Status Filter */}
              <div className="relative w-full sm:w-40">
                <select
                  value={statusFilter}
                  onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                  className="w-full pl-4 pr-10 py-2.5 border border-gray-200 rounded-lg text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-50 outline-none bg-gray-50 focus:bg-white transition-all appearance-none cursor-pointer text-role font-semibold"
                >
                  <option value="all">All Status</option>
                  <option value="present">Present</option>
                  <option value="late">Late</option>
                  <option value="absent">Absent</option>
                </select>
              </div>

              {/* Search */}
              <div className="relative w-full sm:w-56">
                <Search size={16} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search name..."
                  value={search}
                  onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}
                  className="w-full pl-10 pr-4 py-2.5 bg-gray-50 focus:bg-white border border-gray-200 rounded-lg text-sm focus:border-role focus:ring-2 focus:ring-role/10 outline-none transition-all"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-3 text-xs font-bold text-gray-600 uppercase tracking-wider w-12 text-center">#</th>
                  <th onClick={() => handleSort('name')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                    Name <SortIcon active={sortColumn === 'name'} direction={sortDirection} />
                  </th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100">{activeTab === 'student' ? 'Class' : 'Role'}</th>
                  <th onClick={() => handleSort('date')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                    Date <SortIcon active={sortColumn === 'date'} direction={sortDirection} />
                  </th>
                  <th className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100">Attendance</th>
                  <th onClick={() => handleSort('check_in')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                    Time In <SortIcon active={sortColumn === 'check_in'} direction={sortDirection} />
                  </th>
                  <th onClick={() => handleSort('check_out')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                    Time Out <SortIcon active={sortColumn === 'check_out'} direction={sortDirection} />
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8} className="px-6 py-12 text-center text-gray-400 text-sm"><div className="flex justify-center"><div className="w-6 h-6 border-2 border-role border-t-transparent rounded-full animate-spin" /></div></td></tr>
                ) : !submitted ? (
                  <tr><td colSpan={8} className="px-6 py-12 text-center text-gray-500 text-sm">Select a date and click Generate Report.</td></tr>
                ) : currentData.length === 0 ? (
                  <tr><td colSpan={8} className="px-6 py-12 text-center text-gray-500 text-sm">No attendance records match your filters.</td></tr>
                ) : currentData.map((row, i) => (
                  <tr key={i} className="hover:bg-gray-50 border-b border-gray-100 last:border-0">
                    <td className="px-4 py-3 text-sm text-gray-500 text-center">{startIndex + i + 1}</td>
                    <td className="px-6 py-3 text-sm font-semibold text-gray-800">{row.name}</td>
                    <td className="px-6 py-3 text-sm text-gray-600">{row.class}</td>
                    <td className="px-6 py-3 text-sm text-gray-600">{formatStandardDate(row.date)}</td>
                    <td className="px-6 py-3 whitespace-nowrap">{statusBadge(row.status)}<WorkOrderTag row={row} /></td>
                    <td className="px-6 py-3 text-sm text-gray-600">{row.check_in}</td>
                    <td className="px-6 py-3 text-sm text-gray-600">{row.check_out}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!loading && submitted && (
            <div className="flex flex-col sm:flex-row justify-between items-center mt-6 text-sm text-gray-500 gap-4">
              <p>Showing {startIndex + (currentData.length > 0 ? 1 : 0)} to {endIndex} of {totalItems} entries</p>
              {totalPages > 1 && (
                <Pagination className="mx-0 w-auto">
                  <PaginationContent>
                    <PaginationItem><PaginationPrevious onClick={() => setCurrentPage(currentPage - 1)} className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'} /></PaginationItem>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                      <PaginationItem key={page}><PaginationLink onClick={() => setCurrentPage(page)} isActive={currentPage === page} className="cursor-pointer">{page}</PaginationLink></PaginationItem>
                    ))}
                    <PaginationItem><PaginationNext onClick={() => setCurrentPage(currentPage + 1)} className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'} /></PaginationItem>
                  </PaginationContent>
                </Pagination>
              )}
            </div>
          )}

        </div>
      </div>
    </motion.div>
  );
};

// ─── 2. Infographic Report ──────────────────────────────────────────────────
const InfographicReport = () => {
  const classes = useClasses();
  const [activeTab, setActiveTab] = useState('student');
  const [activeStatusTab, setActiveStatusTab] = useState<'absent' | 'present' | 'late'>('absent');
  const [viewType, setViewType] = useState<'date' | 'month'>('month');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [isMounted, setIsMounted] = useState(false);
  const [chartData, setChartData] = useState<any[]>([]);
  const [listRows, setListRows] = useState<ReportRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [sortColumn, setSortColumn] = useState<InfographicSortColumn>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const { role } = useAuth();
  const canSeeStaffAndTeacher = role === 'Admin' || role === 'Security';

  useEffect(() => {
    const timer = setTimeout(() => setIsMounted(true), 500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    setSortColumn(null);
  }, [viewType, activeTab]);

  const handleSubmit = async () => {
    setLoading(true);
    try {
      if (viewType === 'month' && selectedMonth) {
        const r = await axios.get('/api/reports/monthly', { params: { month: selectedMonth, type: activeTab } });
        setChartData(r.data.chartData ?? []);
        setListRows(r.data.data ?? []);
        setStats(null);
      } else if (viewType === 'date' && selectedDate) {
        const r = await axios.get('/api/reports/attendance', { params: { date: selectedDate, type: activeTab } });
        setListRows(r.data.data ?? []);
        setStats(r.data.stats ?? null);
        setChartData([]);
      }
    } catch { setChartData([]); setListRows([]); setStats(null); }
    finally { setLoading(false); }
  };

  const filteredList = listRows.filter(r => {
    const matchStatus = viewType === 'date' ? r.status === activeStatusTab : true;
    return matchStatus && r.name?.toLowerCase().includes(search.toLowerCase());
  });

  const sortedList = useMemo(() => {
    if (!sortColumn) return filteredList;
    return [...filteredList].sort((a: any, b: any) => {
      if (sortColumn === 'name') {
        const cmp = (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
        return sortDirection === 'asc' ? cmp : -cmp;
      }
      if (sortColumn === 'date') {
        return compareNullableNumbers(parseDateValue(a.date), parseDateValue(b.date), sortDirection);
      }
      if (sortColumn === 'check_in') {
        return compareNullableNumbers(parseTimeValue(a.check_in), parseTimeValue(b.check_in), sortDirection);
      }
      if (sortColumn === 'check_out') {
        return compareNullableNumbers(parseTimeValue(a.check_out), parseTimeValue(b.check_out), sortDirection);
      }
      if (['present', 'work_order', 'late', 'absent', 'rate'].includes(sortColumn)) {
        const aNum = Number(a[sortColumn] ?? 0);
        const bNum = Number(b[sortColumn] ?? 0);
        return sortDirection === 'asc' ? aNum - bNum : bNum - aNum;
      }
      return 0;
    });
  }, [filteredList, sortColumn, sortDirection]);

  const { currentPage, setCurrentPage, totalPages, startIndex, endIndex, currentData, totalItems } = usePagination(sortedList, 20);

  const handleSort = (column: Exclude<InfographicSortColumn, null>) => {
    if (sortColumn === column) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const totalPresent = stats ? stats.present : 0;
  const totalLate = stats ? stats.late : 0;
  const totalAbsent = stats ? stats.absent : 0;
  const total = stats ? stats.total : 0;

  const pct = total > 0 ? Math.round(((totalPresent + totalLate) / total) * 1000) / 10 : 0;

  const displayData = chartData.length > 0
    ? chartData.map(d => ({ name: String(d.day), present: d.present, absent: d.absent }))
    : [];

  const handleExportPDF = () => {
    if (sortedList.length === 0) return;
    const isStudent = activeTab === 'student';
    const title = `${activeTab} ${activeStatusTab} List (${viewType === 'month' ? selectedMonth : formatStandardDate(selectedDate)})`;

    let theadHtml = `<tr><th style="width:5%">No</th><th style="width:25%">Name</th>`;
    if (isStudent) theadHtml += `<th style="width:15%">Class</th>`;
    theadHtml += `<th style="width:10%">Date</th><th style="width:10%">Attendance</th><th style="width:10%">Time In</th><th style="width:10%">Time Out</th>`;
    if (activeStatusTab === 'present' || activeStatusTab === 'late') {
      theadHtml += `<th style="width:10%">Reason</th><th style="width:10%">Location</th>`;
    }
    theadHtml += `</tr>`;

    const tbodyHtml = sortedList.map((row, i) => {
      let tr = `<tr><td style="text-align:center">${i + 1}</td><td style="font-weight:bold">${row.name}</td>`;
      if (isStudent) tr += `<td style="text-align:center">${row.class ?? '-'}</td>`;
      tr += `<td style="text-align:center">${formatStandardDate(row.date) ?? '-'}</td>`;
      tr += `<td style="text-align:center">${(row.status || '').toUpperCase()}</td>`;
      tr += `<td style="text-align:center">${row.check_in ?? '-'}</td>`;
      tr += `<td style="text-align:center">${row.check_out ?? '-'}</td>`;
      if (activeStatusTab === 'present' || activeStatusTab === 'late') {
        tr += `<td style="text-align:center">${workOrderText(row)}</td><td style="text-align:center">${(row as any).work_order_location ?? '-'}</td>`;
      }
      tr += `</tr>`;
      return tr;
    }).join('');

    generateStandardPDF(title, theadHtml, tbodyHtml, null);
  };

  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-full mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-role">Infographic Report</h2>
          <p className="text-gray-500 text-sm mt-1">View monthly attendance infographics and statistics.</p>
        </div>
        <div className="bg-white p-1 rounded-lg border border-gray-200 shadow-sm flex">
          {['Student', ...(canSeeStaffAndTeacher ? ['Teacher', 'Staff'] : [])].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab.toLowerCase())}
              className={`px-4 py-2 rounded-md text-sm font-semibold transition-all ${activeTab === tab.toLowerCase() ? 'bg-role text-white shadow-md' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-8">
        <div className="p-8">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
            <h3 className="text-lg font-bold text-role">Report</h3>
            <div className="bg-gray-50 p-1 rounded-lg border border-gray-200 flex">
              <button onClick={() => setViewType('date')} className={`px-5 py-2 rounded-md text-sm font-semibold transition-all ${viewType === 'date' ? 'bg-white text-role shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>By Date</button>
              <button onClick={() => setViewType('month')} className={`px-5 py-2 rounded-md text-sm font-semibold transition-all ${viewType === 'month' ? 'bg-white text-role shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>By Month</button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-6 items-start md:items-center">
            {viewType === 'month' ? (
              <div className="w-full md:w-64 space-y-2">
                <label className="block text-sm font-bold text-role"><span className="text-[#c53336] mr-1">*</span> Month</label>
                <input type="month" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="w-full px-4 py-2.5 rounded-lg bg-gray-50 border border-gray-200 focus:border-role outline-none transition-all text-gray-700" />
              </div>
            ) : (
              <div className="w-full md:w-64 space-y-2">
                <label className="block text-sm font-bold text-role"><span className="text-[#c53336] mr-1">*</span> Date</label>
                <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="w-full px-4 py-2.5 rounded-lg bg-gray-50 border border-gray-200 focus:border-role outline-none transition-all text-gray-700" />
              </div>
            )}
            <div className="mt-4 md:mt-0 md:ml-auto self-end md:self-center pt-6">
              <button onClick={handleSubmit} disabled={loading || (viewType === 'month' ? !selectedMonth : !selectedDate)} className="bg-role hover:bg-role-dark text-white px-8 py-2.5 rounded-lg font-bold shadow-lg shadow-role/20 transition-all transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 min-w-[120px]">
                {loading ? 'Loading...' : 'Generate'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {viewType !== 'month' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col p-6 items-center justify-center">
            <Users size={32} className="text-role mb-2" />
            <p className="text-3xl font-bold text-role">{total}</p>
            <p className="text-xs text-gray-500 uppercase tracking-wider font-bold">Total Expected</p>
          </div>
          <div className="bg-role rounded-xl shadow-sm p-6 flex flex-col items-center justify-center text-white">
            <p className="text-4xl font-bold mb-1">{totalPresent}</p>
            <p className="text-sm font-medium opacity-90">Total Present</p>
          </div>
          <div className="bg-yellow-500 rounded-xl shadow-sm p-6 flex flex-col items-center justify-center text-white">
            <p className="text-4xl font-bold mb-1">{totalLate}</p>
            <p className="text-sm font-medium opacity-90">Total Late</p>
          </div>
          <div className="bg-[#c53336] rounded-xl shadow-sm p-6 flex flex-col items-center justify-center text-white">
            <p className="text-4xl font-bold mb-1">{totalAbsent}</p>
            <p className="text-sm font-medium opacity-90">Total Absent</p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-8">
        <div className="p-6 border-b border-gray-100">
          <h3 className="text-lg font-bold text-role">{viewType === 'month' ? 'Daily Attendance Volume' : 'Attendance Summary'}</h3>
        </div>
        <div className="p-6 h-[400px] w-full min-w-0 relative">
          {isMounted && (
            <>
              {viewType === 'month' ? (
                <div className="w-full h-full" style={{ minHeight: '300px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={displayData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} dy={10} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} />
                      <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                      <Line type="monotone" dataKey="present" stroke="#2f4fa8" strokeWidth={3} dot={{ r: 4, fill: '#2f4fa8' }} name="Present & Late" />
                      <Line type="monotone" dataKey="absent" stroke="#c53336" strokeWidth={3} dot={{ r: 4, fill: '#c53336' }} name="Absent" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <CircularProgressBar percentage={pct} total={total} present={totalPresent + totalLate} absent={totalAbsent} />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p className="text-role font-bold text-lg capitalize">List of {activeTab} {viewType === 'month' ? 'in Month' : 'on Date'}</p>
          {viewType === 'date' && (
            <div className="bg-gray-100 p-1 rounded-lg flex">
              {(['absent', 'present', 'late'] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => { setActiveStatusTab(status); setCurrentPage(1); }}
                  className={`px-6 py-1.5 rounded-md text-xs font-bold transition-all capitalize ${activeStatusTab === status ? 'bg-white text-role shadow-sm' : 'text-gray-500 hover:text-role'
                    }`}
                >
                  {status}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-6">
          <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6">
            <ExportButtons
              onCopy={() => exportCopy(sortedList)}
              onExportCSV={() => exportCSV(sortedList, 'infographic')}
              onExportExcel={() => exportCSV(sortedList, 'infographic')}
              onExportPDF={handleExportPDF}
              onPrint={handleExportPDF}
            />
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-sm text-gray-500">Search:</span>
              <input type="text" value={search} onChange={e => { setSearch(e.target.value); setCurrentPage(1); }} className="w-full sm:w-48 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded text-sm focus:border-role focus:bg-white focus:ring-2 outline-none transition-all" />
            </div>
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider w-12 text-center">#</th>
                  <th onClick={() => handleSort('name')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                    Name <SortIcon active={sortColumn === 'name'} direction={sortDirection} />
                  </th>
                  {activeTab === 'student' && (
                    <th className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100">Class</th>
                  )}
                  {viewType === 'month' ? (
                    <>
                      <th onClick={() => handleSort('present')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                        Present <SortIcon active={sortColumn === 'present'} direction={sortDirection} />
                      </th>
                      <th onClick={() => handleSort('work_order')} title="Days credited as present because of a work order (already included in Present)" className="px-6 py-3 text-xs font-bold text-teal-700 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none whitespace-nowrap">
                        Work Order <SortIcon active={sortColumn === 'work_order'} direction={sortDirection} />
                      </th>
                      <th onClick={() => handleSort('late')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                        Late <SortIcon active={sortColumn === 'late'} direction={sortDirection} />
                      </th>
                      <th onClick={() => handleSort('absent')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                        Absent <SortIcon active={sortColumn === 'absent'} direction={sortDirection} />
                      </th>
                      <th onClick={() => handleSort('rate')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider cursor-pointer hover:bg-gray-100 select-none">
                        Rate <SortIcon active={sortColumn === 'rate'} direction={sortDirection} />
                      </th>
                    </>
                  ) : (
                    <>
                      <th onClick={() => handleSort('date')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                        Date <SortIcon active={sortColumn === 'date'} direction={sortDirection} />
                      </th>
                      <th className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100">Attendance</th>
                      <th onClick={() => handleSort('check_in')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                        Time In <SortIcon active={sortColumn === 'check_in'} direction={sortDirection} />
                      </th>
                      <th onClick={() => handleSort('check_out')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider cursor-pointer hover:bg-gray-100 select-none">
                        Time Out <SortIcon active={sortColumn === 'check_out'} direction={sortDirection} />
                      </th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {currentData.length === 0 ? (
                  <tr>
                    <td colSpan={(activeTab === 'student' ? 7 : 6) + (viewType === 'month' ? 1 : 0)} className="px-6 py-8 text-center text-gray-500 text-sm">
                      No data available in table
                    </td>
                  </tr>
                ) : currentData.map((row: any, i) => (
                  <tr key={i} className="hover:bg-gray-50 border-b border-gray-100 last:border-0">
                    <td className="px-4 py-3 text-sm text-gray-500 text-center">{startIndex + i + 1}</td>
                    <td className="px-6 py-3 text-sm font-semibold text-gray-800">{row.name}</td>
                    {activeTab === 'student' && <td className="px-6 py-3 text-sm text-gray-600">{row.class ?? '-'}</td>}
                    <td className="px-6 py-3 text-sm text-gray-600">{viewType === 'month' ? row.present : (formatStandardDate(row.date) ?? '-')}</td>
                    {viewType === 'month' && (
                      <td className="px-6 py-3 text-sm">
                        {row.work_order > 0
                          ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-teal-700 border border-teal-100"><Briefcase size={11} /> {row.work_order}</span>
                          : <span className="text-gray-300">0</span>}
                      </td>
                    )}
                    <td className="px-6 py-3 text-sm text-gray-600 whitespace-nowrap">{viewType === 'month' ? row.late : (row.status ? <>{statusBadge(row.status)}<WorkOrderTag row={row} /></> : '-')}</td>
                    <td className="px-6 py-3 text-sm text-gray-600">{viewType === 'month' ? row.absent : (row.check_in ?? '-')}</td>
                    <td className="px-6 py-3 text-sm font-mono text-gray-600">{viewType === 'month' ? `${row.rate}%` : (row.check_out ?? '-')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!loading && (
            <div className="flex flex-col sm:flex-row justify-between items-center mt-6 text-sm text-gray-500 gap-4">
              <p>Showing {startIndex + (currentData.length > 0 ? 1 : 0)} to {endIndex} of {totalItems} entries</p>
              {totalPages > 1 && (
                <Pagination className="mx-0 w-auto">
                  <PaginationContent>
                    <PaginationItem><PaginationPrevious onClick={() => setCurrentPage(currentPage - 1)} className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'} /></PaginationItem>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                      <PaginationItem key={page}><PaginationLink onClick={() => setCurrentPage(page)} isActive={currentPage === page} className="cursor-pointer">{page}</PaginationLink></PaginationItem>
                    ))}
                    <PaginationItem><PaginationNext onClick={() => setCurrentPage(currentPage + 1)} className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'} /></PaginationItem>
                  </PaginationContent>
                </Pagination>
              )}
            </div>
          )}

        </div>
      </div>
    </motion.div>
  );
};

// ─── 3. Summary Report (Classes only) ────────────────────────────────────────
// ─── 3. Summary Report (Classes only) ────────────────────────────────────────
const SummaryReport = () => {
  const [selectedDate, setSelectedDate] = useState('');
  const [tableData, setTableData] = useState<SummaryRow[]>([]);
  const [stats, setStats] = useState<{ present: number; absent: number; total: number } | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [sortColumn, setSortColumn] = useState<SummarySortColumn>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const handleSubmit = async () => {
    if (!selectedDate) return;
    setLoading(true); setSubmitted(true);
    try {
      const r = await axios.get('/api/reports/summary', { params: { date: selectedDate } });
      setTableData(r.data.data ?? []);
      setStats(r.data.stats ?? null);
    } catch { setTableData([]); setStats(null); }
    finally { setLoading(false); }
  };

  const filtered = tableData.filter(r =>
    r.class_name.toLowerCase().includes(search.toLowerCase()) ||
    r.teacher.toLowerCase().includes(search.toLowerCase())
  );

  const sorted = useMemo(() => {
    if (!sortColumn) return filtered;
    return [...filtered].sort((a, b) => {
      if (sortColumn === 'class_name' || sortColumn === 'teacher') {
        const cmp = (a[sortColumn] || '').localeCompare(b[sortColumn] || '', undefined, {
          numeric: true,
          sensitivity: 'base',
        });
        return sortDirection === 'asc' ? cmp : -cmp;
      }
      const aNum = Number(a[sortColumn] ?? 0);
      const bNum = Number(b[sortColumn] ?? 0);
      return sortDirection === 'asc' ? aNum - bNum : bNum - aNum;
    });
  }, [filtered, sortColumn, sortDirection]);

  const { currentPage, setCurrentPage, totalPages, startIndex, endIndex, currentData, totalItems } = usePagination(sorted, 20);

  const handleSort = (column: Exclude<SummarySortColumn, null>) => {
    if (sortColumn === column) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const handleExportPDF = () => {
    if (sorted.length === 0) return;
    const title = `Summary Report (${formatStandardDate(selectedDate)})`;

    const theadHtml = `
      <tr>
        <th style="width:5%">#</th>
        <th style="width:25%">Class Name</th>
        <th style="width:30%">Classroom Teacher</th>
        <th style="width:10%">Total Students</th>
        <th style="width:10%">Present</th>
        <th style="width:10%">Present %</th>
        <th style="width:10%">Absent</th>
        <th style="width:10%">Absent %</th>
      </tr>
    `;

    const tbodyHtml = sorted.map((row, i) => `
      <tr>
        <td style="text-align:center">${i + 1}</td>
        <td style="font-weight:bold; color:#c53336">${row.class_name}</td>
        <td>${row.teacher}</td>
        <td style="text-align:center">${row.total_students}</td>
        <td style="text-align:center">${row.present}</td>
        <td style="text-align:center">${row.present_pct.toFixed(2)}</td>
        <td style="text-align:center">${row.absent}</td>
        <td style="text-align:center">${row.absent_pct.toFixed(2)}</td>
      </tr>
    `).join('');

    generateStandardPDF(title, theadHtml, tbodyHtml, null);
  };

  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-full mx-auto">
      <div className="mb-6 flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-role">Summary Report</h2>
          <p className="text-gray-500 text-sm mt-1">Review aggregated daily class attendance statistics.</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-8">
        <div className="p-8">
          <h3 className="text-lg font-bold text-role mb-6">Report Date</h3>
          <div className="flex flex-col md:flex-row gap-6 items-start md:items-center">
            <div className="w-full md:w-64 space-y-2">
              <label className="block text-sm font-bold text-role"><span className="text-[#c53336] mr-1">*</span> Date</label>
              <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="w-full px-4 py-2.5 rounded-lg bg-gray-50 border border-gray-200 focus:border-role outline-none transition-all text-gray-700" />
            </div>
            <div className="mt-4 md:mt-0 md:ml-auto self-end md:self-center pt-6">
              <button onClick={handleSubmit} disabled={loading || !selectedDate} className="bg-role hover:bg-role-dark text-white px-8 py-2.5 rounded-lg font-bold shadow-lg shadow-role/20 transition-all disabled:opacity-50 min-w-[120px]">
                {loading ? 'Loading...' : 'Generate'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
            <div className="bg-role text-white p-4 flex items-center justify-center h-24"><Users size={40} /></div>
            <div className="flex border-t border-gray-100 divide-x divide-gray-100 bg-white">
              <div className="flex-1 p-4 text-center">
                <p className="text-xl font-bold text-role">{stats?.present ?? 0}</p>
                <p className="text-xs text-gray-500 uppercase tracking-wider">Present</p>
              </div>
              <div className="flex-1 p-4 text-center">
                <p className="text-xl font-bold text-[#c53336]">{stats?.absent ?? 0}</p>
                <p className="text-xs text-gray-500 uppercase tracking-wider">Absent</p>
              </div>
            </div>
          </div>
          <div className="bg-role rounded-xl shadow-sm p-6 flex flex-col items-center justify-center text-white h-full min-h-[140px]">
            <p className="text-4xl font-bold mb-1">{stats?.present ?? 0}</p>
            <p className="text-sm font-medium opacity-90">Total Present</p>
          </div>
          <div className="bg-[#c53336] rounded-xl shadow-sm p-6 flex flex-col items-center justify-center text-white h-full min-h-[140px]">
            <p className="text-4xl font-bold mb-1">{stats?.absent ?? 0}</p>
            <p className="text-sm font-medium opacity-90">Total Absent</p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100">
          <p className="text-gray-500 text-sm">Classroom breakdown summary</p>
        </div>

        <div className="p-6">
          <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6">
            <ExportButtons
              onCopy={() => exportCopy(sorted)}
              onExportCSV={() => exportCSV(sorted, 'summary')}
              onExportExcel={() => exportCSV(sorted, 'summary')}
              onExportPDF={handleExportPDF}
              onPrint={handleExportPDF}
            />
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-sm text-gray-500">Search:</span>
              <input type="text" value={search} onChange={e => { setSearch(e.target.value); setCurrentPage(1); }} className="w-full sm:w-48 px-3 py-1.5 bg-gray-50 border border-gray-200 focus:bg-white rounded text-sm focus:border-role outline-none transition-all" />
            </div>
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-3 text-xs font-bold text-gray-600 uppercase tracking-wider w-12 text-center">#</th>
                  <th onClick={() => handleSort('class_name')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                    Class Name <SortIcon active={sortColumn === 'class_name'} direction={sortDirection} />
                  </th>
                  <th onClick={() => handleSort('teacher')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                    Classroom Teacher <SortIcon active={sortColumn === 'teacher'} direction={sortDirection} />
                  </th>
                  <th onClick={() => handleSort('total_students')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                    Total Number of Students <SortIcon active={sortColumn === 'total_students'} direction={sortDirection} />
                  </th>
                  <th onClick={() => handleSort('present')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                    Present <SortIcon active={sortColumn === 'present'} direction={sortDirection} />
                  </th>
                  <th onClick={() => handleSort('present_pct')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                    Present % <SortIcon active={sortColumn === 'present_pct'} direction={sortDirection} />
                  </th>
                  <th onClick={() => handleSort('absent')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                    Absent <SortIcon active={sortColumn === 'absent'} direction={sortDirection} />
                  </th>
                  <th onClick={() => handleSort('absent_pct')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider cursor-pointer hover:bg-gray-100 select-none">
                    Absent % <SortIcon active={sortColumn === 'absent_pct'} direction={sortDirection} />
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8} className="px-6 py-12 text-center text-gray-400 text-sm"><div className="flex justify-center"><div className="w-6 h-6 border-2 border-role border-t-transparent rounded-full animate-spin" /></div></td></tr>
                ) : !submitted ? (
                  <tr><td colSpan={8} className="px-6 py-12 text-center text-gray-500 text-sm">Select a date and click Generate.</td></tr>
                ) : currentData.length === 0 ? (
                  <tr><td colSpan={8} className="px-6 py-12 text-center text-gray-500 text-sm">No data available.</td></tr>
                ) : currentData.map((row, i) => (
                  <tr key={row.classroom_id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 text-sm text-gray-600 border-r border-gray-100">{startIndex + i + 1}</td>
                    <td className="px-6 py-3 text-sm text-[#c53336] font-bold border-r border-gray-100">{row.class_name}</td>
                    <td className="px-6 py-3 text-sm text-gray-600 border-r border-gray-100 uppercase">{row.teacher}</td>
                    <td className="px-6 py-3 text-sm text-gray-600 border-r border-gray-100 font-mono text-center">{row.total_students}</td>
                    <td className="px-6 py-3 text-sm text-gray-600 border-r border-gray-100 font-mono text-center">{row.present}</td>
                    <td className="px-6 py-3 text-sm text-gray-600 border-r border-gray-100 font-mono text-center">{row.present_pct.toFixed(2)}</td>
                    <td className="px-6 py-3 text-sm text-gray-600 border-r border-gray-100 font-mono text-center">{row.absent}</td>
                    <td className="px-6 py-3 text-sm text-gray-600 font-mono text-center">{row.absent_pct.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!loading && submitted && (
            <div className="flex flex-col sm:flex-row justify-between items-center mt-6 text-sm text-gray-500 gap-4">
              <p>Showing {startIndex + (currentData.length > 0 ? 1 : 0)} to {endIndex} of {totalItems} entries</p>
              {totalPages > 1 && (
                <Pagination className="mx-0 w-auto">
                  <PaginationContent>
                    <PaginationItem><PaginationPrevious onClick={() => setCurrentPage(currentPage - 1)} className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'} /></PaginationItem>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                      <PaginationItem key={page}><PaginationLink onClick={() => setCurrentPage(page)} isActive={currentPage === page} className="cursor-pointer">{page}</PaginationLink></PaginationItem>
                    ))}
                    <PaginationItem><PaginationNext onClick={() => setCurrentPage(currentPage + 1)} className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'} /></PaginationItem>
                  </PaginationContent>
                </Pagination>
              )}
            </div>
          )}

        </div>
      </div>
    </motion.div>
  );
};


// ─── 4. Individual Student Report ────────────────────────────────────────────
const IndividualStudentReport = () => {
  const [studentIc, setStudentIc] = useState('');
  const [activeMonth, setActiveMonth] = useState(new Date().getMonth() + 1);
  const [activeYear] = useState(new Date().getFullYear());
  const [sortColumn, setSortColumn] = useState<'date' | 'timeIn' | 'timeOut' | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  // API State
  const [reportData, setReportData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sortedLogs = useMemo(() => {
    const logs = reportData?.logs || [];
    if (!sortColumn) return logs;
    return [...logs].sort((a: any, b: any) => {
      if (sortColumn === 'date') {
        return compareNullableNumbers(parseDateValue(a.date), parseDateValue(b.date), sortDirection);
      }
      if (sortColumn === 'timeIn') {
        return compareNullableNumbers(parseTimeValue(a.timeIn), parseTimeValue(b.timeIn), sortDirection);
      }
      if (sortColumn === 'timeOut') {
        return compareNullableNumbers(parseTimeValue(a.timeOut), parseTimeValue(b.timeOut), sortDirection);
      }
      return 0;
    });
  }, [reportData, sortColumn, sortDirection]);

  const { currentPage, setCurrentPage, totalPages, startIndex, endIndex, currentData, totalItems } = usePagination(sortedLogs, 10);

  const handleSort = (column: 'date' | 'timeIn' | 'timeOut') => {
    if (sortColumn === column) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const fetchReport = async (icToFetch: string, monthToFetch: number) => {
    if (!icToFetch) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const response = await axios.post('/api/reports/parent-student', {
        ic_number: icToFetch,
        month: monthToFetch,
        year: activeYear
      });
      if (response.data.success) {
        setReportData(response.data);
        setCurrentPage(1);
      }
    } catch (error: any) {
      setReportData(null);
      setErrorMsg(error.response?.data?.message || "Failed to fetch attendance data.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchReport(studentIc, activeMonth);
  };

  const handleMonthChange = (month: number) => {
    setActiveMonth(month);
    if (reportData?.student?.ic_number) {
      fetchReport(reportData.student.ic_number, month);
    }
  };

  // --- EXPORT TRIGGERS ---
  const handleCopy = () => {
    if (!sortedLogs.length) return;
    const text = ['Date\tAttendance\tTime In\tTime Out\tReason', ...sortedLogs.map((r: any) => `${r.date}\t${r.attendance}\t${r.timeIn}\t${r.timeOut}\t${r.reason}`)].join('\n');
    navigator.clipboard.writeText(text).then(() => alert("Table copied to clipboard!")).catch(() => { });
  };

  const handleExportPDF = () => {
    if (!reportData || !sortedLogs.length) return;
    const title = `${reportData.student.name} - Attendance Report (${activeMonth}/${activeYear})`;
    const thead = `<tr><th style="width:5%">No</th><th style="width:20%">Date</th><th style="width:20%">Attendance</th><th style="width:15%">Time In</th><th style="width:15%">Time Out</th><th style="width:25%">Reason</th></tr>`;
    const tbody = sortedLogs.map((r: any, i: number) => `<tr><td style="text-align:center">${i + 1}</td><td style="text-align:center">${r.date}</td><td style="text-align:center; text-transform:capitalize">${r.attendance}</td><td style="text-align:center">${r.timeIn}</td><td style="text-align:center">${r.timeOut}</td><td>${r.reason}</td></tr>`).join('');
    generateStandardPDF(title, thead, tbody, null);
  };

  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="space-y-8 max-w-full mx-auto">
      <div className="mb-2">
        <h2 className="text-2xl font-bold text-role">Individual Student Report</h2>
        <p className="text-gray-500 text-sm mt-1">Review specific student monthly attendance history.</p>
      </div>

      {/* Search Section */}
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
        <h2 className="text-lg font-bold text-role mb-6 border-b border-gray-100 pb-4">Check Student Record</h2>
        <form onSubmit={handleSearch} className="max-w-xl">
          <div className="space-y-2">
            <label className="block text-sm font-bold text-role"><span className="text-[#c7393b] mr-1">*</span> Student IC Number</label>
            <div className="flex flex-col sm:flex-row gap-4">
              <input
                type="text"
                value={studentIc}
                onChange={(e) => setStudentIc(e.target.value.replace(/\D/g, ''))}
                maxLength={12}
                placeholder="e.g. 080101112233"
                className="flex-1 px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 focus:border-role focus:ring-2 focus:ring-role/10 outline-none transition-all text-gray-700 font-mono font-bold"
              />
              <button
                type="submit"
                disabled={isLoading || studentIc.length < 12}
                className="bg-role hover:bg-role-dark text-white px-8 py-3 rounded-xl font-bold shadow-lg shadow-role/20 transition-all uppercase tracking-wider text-sm disabled:opacity-50"
              >
                {isLoading ? 'Checking...' : 'Check'}
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-1">Enter the 12-digit MyKad/MyKid number without dashes or spaces.</p>
          </div>
        </form>

        {errorMsg && (
          <div className="mt-4 p-4 bg-red-50 border border-red-100 rounded-xl flex items-center gap-3 text-red-600 text-sm">
            <AlertCircle size={18} className="flex-shrink-0" />
            <p>{errorMsg}</p>
          </div>
        )}
      </div>

      {/* Display Data if Found */}
      {reportData && (
        <AnimatePresence>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">

            {/* Header Info */}
            <div className="bg-role rounded-2xl p-6 text-white shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h3 className="text-2xl font-black">{reportData.student.name}</h3>
                <p className="text-blue-200 font-mono mt-1">{reportData.student.ic_number}</p>
              </div>
              <div className="bg-white/10 px-4 py-2 rounded-lg backdrop-blur-sm border border-white/20 text-center">
                <p className="text-xs text-blue-200 font-bold uppercase tracking-wider">Selected Month</p>
                <p className="text-xl font-bold">{new Date(activeYear, activeMonth - 1).toLocaleString('default', { month: 'long', year: 'numeric' })}</p>
              </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="rounded-2xl overflow-hidden shadow-sm border border-gray-100 flex flex-col h-32 md:col-span-2">
                <div className="bg-white h-full flex">
                  <div className="flex-1 border-r border-gray-100 flex flex-col items-center justify-center p-4">
                    <Users size={24} className="text-role mb-2" />
                    <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider text-center">Monthly Record</span>
                  </div>
                  <div className="flex-[2] flex flex-col justify-center px-6 bg-gray-50">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-bold text-gray-500 uppercase">Present Rate</span>
                      <span className="text-sm font-black text-role">
                        {reportData.stats.present + reportData.stats.late + reportData.stats.absent > 0
                          ? Math.round(((reportData.stats.present + reportData.stats.late) / (reportData.stats.present + reportData.stats.late + reportData.stats.absent)) * 100)
                          : 0}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-role h-2 rounded-full" style={{ width: `${reportData.stats.present + reportData.stats.late + reportData.stats.absent > 0 ? Math.round(((reportData.stats.present + reportData.stats.late) / (reportData.stats.present + reportData.stats.late + reportData.stats.absent)) * 100) : 0}%` }}></div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-role rounded-2xl p-6 text-white shadow-lg flex flex-col items-center justify-center h-32">
                <h3 className="text-4xl font-black mb-1">{reportData.stats.present + reportData.stats.late}</h3>
                <p className="text-xs font-bold opacity-90 uppercase tracking-wider">Days Present</p>
              </div>

              <div className="bg-[#c7393b] rounded-2xl p-6 text-white shadow-lg flex flex-col items-center justify-center h-32">
                <h3 className="text-4xl font-black mb-1">{reportData.stats.absent}</h3>
                <p className="text-xs font-bold opacity-90 uppercase tracking-wider">Days Absent</p>
              </div>
            </div>

            {/* Monthly Log Table */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col min-w-0">
              <MonthTabs
                activeMonth={activeMonth}
                onMonthChange={handleMonthChange}
                isLoading={isLoading}
              />

              <div className="flex-1 w-full overflow-hidden mt-4">
                <div className="mb-4 flex flex-col sm:flex-row justify-between items-center gap-4">
                  <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider">
                    Attendance Log: {new Date(activeYear, activeMonth - 1).toLocaleString('default', { month: 'long' })}
                  </h3>
                  <ExportButtons
                    onCopy={handleCopy}
                    onExportCSV={() => exportCSV(sortedLogs, 'individual_student_report')}
                    onExportExcel={() => exportCSV(sortedLogs, 'individual_student_report')}
                    onExportPDF={handleExportPDF}
                    onPrint={handleExportPDF}
                  />
                </div>

                <div className="overflow-x-auto border border-gray-200 rounded-lg">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200">
                        <th onClick={() => handleSort('date')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                          Date <SortIcon active={sortColumn === 'date'} direction={sortDirection} />
                        </th>
                        <th className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100">Attendance</th>
                        <th onClick={() => handleSort('timeIn')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                          Time In <SortIcon active={sortColumn === 'timeIn'} direction={sortDirection} />
                        </th>
                        <th onClick={() => handleSort('timeOut')} className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider border-r border-gray-100 cursor-pointer hover:bg-gray-100 select-none">
                          Time Out <SortIcon active={sortColumn === 'timeOut'} direction={sortDirection} />
                        </th>
                        <th className="px-6 py-3 text-xs font-bold text-gray-800 uppercase tracking-wider">Reason / Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentData.length > 0 ? (
                        currentData.map((row: any, index: number) => (
                          <tr key={index} className="hover:bg-gray-50/50 transition-colors border-b border-gray-100 last:border-0">
                            <td className="px-6 py-4 text-sm font-semibold text-gray-800 border-r border-gray-100">{row.date}</td>
                            <td className="px-6 py-4 text-sm border-r border-gray-100">
                              <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border ${row.attendance === 'Present' ? 'bg-green-50 text-green-700 border-green-200' :
                                row.attendance === 'Late' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                                  'bg-red-50 text-red-700 border-red-200'
                                }`}>
                                {row.attendance}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-600 border-r border-gray-100 font-mono">{row.timeIn}</td>
                            <td className="px-6 py-4 text-sm text-gray-600 border-r border-gray-100 font-mono">{row.timeOut}</td>
                            <td className="px-6 py-4 text-sm text-gray-600">{row.reason}</td>
                          </tr>
                        ))
                      ) : (
                        <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500 text-sm">No attendance records found for this month.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {totalItems > 0 && (
                  <div className="flex flex-col sm:flex-row justify-between items-center mt-6 text-sm text-gray-500 gap-4">
                    <p>Showing {startIndex + 1} to {endIndex} of {totalItems} entries</p>
                    {totalPages > 1 && (
                      <Pagination className="mx-0 w-auto">
                        <PaginationContent>
                          <PaginationItem><PaginationPrevious onClick={() => setCurrentPage(currentPage - 1)} className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'} /></PaginationItem>
                          {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                            <PaginationItem key={page}><PaginationLink onClick={() => setCurrentPage(page)} isActive={currentPage === page} className="cursor-pointer">{page}</PaginationLink></PaginationItem>
                          ))}
                          <PaginationItem><PaginationNext onClick={() => setCurrentPage(currentPage + 1)} className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'} /></PaginationItem>
                        </PaginationContent>
                      </Pagination>
                    )}
                  </div>
                )}

              </div>
            </div>

          </motion.div>
        </AnimatePresence>
      )}
    </motion.div>
  );
};

// ─── Main Controller Component ───────────────────────────────────────────────
const CombinedAttendanceReports = () => {
  const [activeReport, setActiveReport] = useState('attendance');

  const renderReport = () => {
    switch (activeReport) {
      case 'attendance': return <AttendanceReport />;
      case 'infographic': return <InfographicReport />;
      case 'summary': return <SummaryReport />;
      case 'individual': return <IndividualStudentReport />;
      default: return <AttendanceReport />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-2 overflow-x-auto scrollbar-hide">
        <div className="flex space-x-2 min-w-max">
          {[
            { id: 'attendance', label: 'Daily Attendance' },
            { id: 'infographic', label: 'Infographic Report' },
            { id: 'summary', label: 'Class Summary Report' },
            { id: 'individual', label: 'Individual Student Report' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveReport(tab.id)}
              className={`px-6 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${activeReport === tab.id
                ? 'bg-role text-white shadow-md'
                : 'text-gray-500 hover:text-role hover:bg-gray-50'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <motion.div
        key={activeReport}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        {renderReport()}
      </motion.div>
    </div>
  );
};

export default function AttendanceReportsPage() {
  return (
    <DashboardLayout activePageId="attendance-reports">
      <CombinedAttendanceReports />
    </DashboardLayout>
  );
}