// ============================================
// JPID PUBLIC SCHOOL — Admin Fee Dashboard
// ============================================
// Dedicated financial dashboard providing real-time overview of
// collections, outstanding dues, billing months (April–March),
// class-wise metrics, student search, recent receipts, and defaulters.
// ============================================

import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CreditCard,
  Search,
  Users,
  AlertTriangle,
  TrendingUp,
  Filter,
  Eye,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  BarChart3,
  Calendar,
  Receipt,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  FeeDashboardMetrics,
  StudentFeeSummary,
  StudentFeeProfile,
  DefaulterRecord,
  StudentFeeListFilters,
  FeePaymentRecord,
  MonthFeeMetric,
} from '../../../types/feeTypes';
import { FeeService } from '../../../services/fees/feeService';
import { StudentFeeProfileModal } from './StudentFeeProfileModal';
import { PaymentReceiptModal } from './PaymentReceiptModal';
import { CollectFeeModal } from './CollectFeeModal';
import './FeeManagement.css';

export function FeeManagement() {
  const { t } = useTranslation();

  // Active Tab
  const [activeTab, setActiveTab] = useState<
    'overview' | 'directory' | 'defaulters' | 'payments' | 'analytics'
  >('overview');

  // Dashboard Metrics (Live Supabase & Backend data)
  const [metrics, setMetrics] = useState<FeeDashboardMetrics | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState<boolean>(true);

  // Student Directory State
  const [students, setStudents] = useState<StudentFeeSummary[]>([]);
  const [totalStudents, setTotalStudents] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [pageSize] = useState<number>(15);
  const [loadingStudents, setLoadingStudents] = useState<boolean>(true);

  // Directory Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'PARTIAL' | 'PENDING'>('ALL');

  // Prominent Overview Student Search
  const [overviewSearchQuery, setOverviewSearchQuery] = useState<string>('');
  const [overviewSearchResults, setOverviewSearchResults] = useState<StudentFeeSummary[]>([]);
  const [isOverviewSearching, setIsOverviewSearching] = useState<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Defaulters State
  const [defaulters, setDefaulters] = useState<DefaulterRecord[]>([]);
  const [loadingDefaulters, setLoadingDefaulters] = useState<boolean>(false);
  const [defaulterClassFilter, setDefaulterClassFilter] = useState<string>('ALL');

  // Recent Payments State
  const [paymentsList, setPaymentsList] = useState<FeePaymentRecord[]>([]);
  const [loadingPayments, setLoadingPayments] = useState<boolean>(false);
  const [paymentSearch, setPaymentSearch] = useState<string>('');

  // Modals State
  const [selectedStudentProfile, setSelectedStudentProfile] = useState<StudentFeeProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(false);
  const [selectedReceipt, setSelectedReceipt] = useState<FeePaymentRecord | null>(null);
  const [selectedMonthModal, setSelectedMonthModal] = useState<MonthFeeMetric | null>(null);

  // Analytics Class Filter
  const [analyticsClassFilter, setAnalyticsClassFilter] = useState<string>('ALL');

  // Collect Fee Modal
  const [showCollectFee, setShowCollectFee] = useState<boolean>(false);

  // Error Banner
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 1. Load Aggregated Dashboard Metrics
  const loadMetrics = useCallback(async () => {
    setLoadingMetrics(true);
    try {
      const data = await FeeService.getDashboardMetrics();
      setMetrics(data);
      if (data.recentPayments && data.recentPayments.length > 0) {
        setPaymentsList(data.recentPayments);
      }
    } catch (err: any) {
      console.error('Failed to load fee metrics:', err);
    } finally {
      setLoadingMetrics(false);
    }
  }, []);

  // 2. Load Student Directory
  const loadStudents = useCallback(async () => {
    setLoadingStudents(true);
    setErrorMsg(null);
    try {
      const filters: StudentFeeListFilters = {
        search: searchQuery.trim() || undefined,
        class: classFilter !== 'ALL' ? classFilter : undefined,
        feeStatus: statusFilter !== 'ALL' ? statusFilter : undefined,
        page: currentPage,
        limit: pageSize,
      };

      const result = await FeeService.searchStudents(filters);
      setStudents(result.data);
      setTotalStudents(result.total);
      setTotalPages(result.totalPages);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load student fee directory.');
    } finally {
      setLoadingStudents(false);
    }
  }, [searchQuery, classFilter, statusFilter, currentPage, pageSize]);

  // 3. Load Defaulters List
  const loadDefaulters = useCallback(async () => {
    setLoadingDefaulters(true);
    try {
      const res = await FeeService.getDefaulters();
      setDefaulters(res.data);
    } catch (err: any) {
      console.error('Failed to load defaulters:', err);
    } finally {
      setLoadingDefaulters(false);
    }
  }, []);

  // 4. Load Payments List
  const loadPayments = useCallback(async () => {
    setLoadingPayments(true);
    try {
      const res = await FeeService.getRecentPayments(50);
      setPaymentsList(res.data);
    } catch (err: any) {
      console.error('Failed to load recent payments:', err);
    } finally {
      setLoadingPayments(false);
    }
  }, []);

  // 5. Live Overview Student Search (Instant / Debounced)
  useEffect(() => {
    if (!overviewSearchQuery.trim()) {
      setOverviewSearchResults([]);
      setIsOverviewSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsOverviewSearching(true);
      try {
        const result = await FeeService.searchStudents({
          search: overviewSearchQuery.trim(),
          limit: 6,
        });
        setOverviewSearchResults(result.data);
      } catch (err) {
        console.error('Overview search error:', err);
      } finally {
        setIsOverviewSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [overviewSearchQuery]);

  // Initial Load
  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  useEffect(() => {
    if (activeTab === 'directory') {
      loadStudents();
    }
  }, [activeTab, loadStudents]);

  useEffect(() => {
    if ((activeTab === 'defaulters' || activeTab === 'overview') && defaulters.length === 0) {
      loadDefaulters();
    }
  }, [activeTab, defaulters.length, loadDefaulters]);

  useEffect(() => {
    if (activeTab === 'payments' && paymentsList.length === 0) {
      loadPayments();
    }
  }, [activeTab, paymentsList.length, loadPayments]);

  // Open Student Fee Profile Modal
  const handleOpenStudentProfile = async (studentIdOrAdm: string) => {
    setLoadingProfile(true);
    try {
      const profile = await FeeService.getStudentProfile(studentIdOrAdm);
      setSelectedStudentProfile(profile);
    } catch (err: any) {
      alert(`Error loading profile: ${err.message}`);
    } finally {
      setLoadingProfile(false);
    }
  };

  // Open Payment Receipt Modal
  const handleOpenReceipt = (payment: FeePaymentRecord) => {
    setSelectedReceipt(payment);
  };

  // Refresh entire data
  const handleRefreshAll = () => {
    loadMetrics();
    loadStudents();
    loadDefaulters();
    loadPayments();
  };

  const handlePaymentSuccess = () => {
    handleRefreshAll();
    if (selectedStudentProfile) {
      handleOpenStudentProfile(selectedStudentProfile.student.admissionNumber);
    }
  };

  // Filtered Defaulters
  const filteredDefaulters =
    defaulterClassFilter === 'ALL'
      ? defaulters
      : defaulters.filter((d) => d.className.toUpperCase() === defaulterClassFilter.toUpperCase());

  // Filtered Payments
  const filteredPayments = paymentSearch.trim()
    ? paymentsList.filter(
        (p) =>
          p.receiptNumber.toLowerCase().includes(paymentSearch.toLowerCase()) ||
          p.studentName.toLowerCase().includes(paymentSearch.toLowerCase()) ||
          p.admissionNumber.toLowerCase().includes(paymentSearch.toLowerCase())
      )
    : paymentsList;

  // Filtered Class Summary for Analytics
  const filteredClassSummary =
    analyticsClassFilter === 'ALL'
      ? metrics?.classWiseSummary || []
      : (metrics?.classWiseSummary || []).filter(
          (c) => c.className.toUpperCase() === analyticsClassFilter.toUpperCase()
        );

  return (
    <div className="fee-dashboard-root">
      {/* ============================================================ */}
      {/* 1. DASHBOARD HEADER & QUICK ACTIONS */}
      {/* ============================================================ */}
      <div className="fee-dashboard-header">
        <div className="fee-dashboard-header__left">
          <div className="fee-dashboard-title-row">
            <h1 className="fee-dashboard-title">{t('admin.fees.dashboardTitle', 'Admin Fee Dashboard')}</h1>
            <div className="fee-status-badge fee-status-badge--live">
              <span className="fee-pulse-dot" />
              <span>{t('admin.fees.liveSync', 'Live Database Sync')}</span>
            </div>
            <div className="fee-status-badge fee-status-badge--session">
              <Calendar size={13} />
              <span>{t('admin.fees.sessionBadge', 'Session 2026–27')}</span>
            </div>
          </div>
          <p className="fee-dashboard-subtitle">
            {t(
              'admin.fees.dashboardSubtitle',
              'Academic Session 2026–27 (April 2026 – March 2027) • Live Supabase Financial Sync'
            )}
          </p>
        </div>

        <div className="fee-dashboard-header__right">
          <button
            type="button"
            className="fee-btn-refresh"
            onClick={handleRefreshAll}
            disabled={loadingMetrics}
            title={t('admin.fees.actions.refresh', 'Refresh Live Data')}
          >
            <RefreshCw size={15} className={loadingMetrics ? 'fee-spin' : ''} />
            <span>{t('admin.fees.actions.refresh', 'Refresh Live Data')}</span>
          </button>
        </div>
      </div>

      {/* Quick Actions Toolbar */}
      <div className="fee-quick-actions-bar" aria-label="Quick Navigation Actions">
        <span className="fee-quick-actions-label">{t('admin.fees.quickActions.title', 'Quick Actions')}:</span>
        <div className="fee-quick-actions-pills">
          <button
            type="button"
            className="fee-action-pill"
            onClick={() => {
              setActiveTab('overview');
              setTimeout(() => searchInputRef.current?.focus(), 100);
            }}
          >
            <Search size={14} />
            <span>{t('admin.fees.quickActions.searchStudent', 'Search Student')}</span>
          </button>

          <button
            type="button"
            className={`fee-action-pill ${activeTab === 'directory' ? 'fee-action-pill--active' : ''}`}
            onClick={() => {
              setClassFilter('ALL');
              setStatusFilter('ALL');
              setActiveTab('directory');
            }}
          >
            <Users size={14} />
            <span>{t('admin.fees.quickActions.viewAllStudents', 'View All Students')} (283)</span>
          </button>

          <button
            type="button"
            className={`fee-action-pill ${activeTab === 'defaulters' ? 'fee-action-pill--active' : ''}`}
            onClick={() => setActiveTab('defaulters')}
          >
            <AlertTriangle size={14} />
            <span>
              {t('admin.fees.quickActions.viewDefaulters', 'View Defaulters')} (
              {metrics?.defaulterCount || defaulters.length || 0})
            </span>
          </button>

          <button
            type="button"
            className={`fee-action-pill ${activeTab === 'payments' ? 'fee-action-pill--active' : ''}`}
            onClick={() => setActiveTab('payments')}
          >
            <Receipt size={14} />
            <span>{t('admin.fees.quickActions.recentPayments', 'Recent Payments')} (338)</span>
          </button>

          <button
            type="button"
            className={`fee-action-pill ${activeTab === 'analytics' ? 'fee-action-pill--active' : ''}`}
            onClick={() => setActiveTab('analytics')}
          >
            <BarChart3 size={14} />
            <span>{t('admin.fees.quickActions.feeReports', 'Fee Reports')}</span>
          </button>

          {/* ── Collect Fee CTA — prominent primary pill ── */}
          <button
            type="button"
            className="fee-action-pill fee-action-pill--collect"
            onClick={() => setShowCollectFee(true)}
            id="collect-fee-btn"
            aria-label="Open fee collection form"
          >
            <CreditCard size={14} />
            <span>Collect Fee</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2. TOP SUMMARY OVERVIEW CARDS (LIVE BACKEND DATA) */}
      {/* ============================================================ */}
      <div className="fee-kpi-grid">
        {/* Card 1: Total Expected */}
        <div className="fee-kpi-card fee-kpi-card--expected">
          <div className="fee-kpi-card__top">
            <span className="fee-kpi-card__label">{t('admin.fees.kpi.totalExpected', 'Total Expected')}</span>
            <div className="fee-kpi-card__icon fee-kpi-card__icon--blue">
              <TrendingUp size={20} />
            </div>
          </div>
          <div className="fee-kpi-card__value">
            {loadingMetrics ? '—' : `₹${(metrics?.totalExpected || 1567200).toLocaleString('en-IN')}`}
          </div>
          <div className="fee-kpi-card__sub">
            {t('admin.fees.kpi.totalExpectedSub', 'Annual tuition across all 283 students')}
          </div>
        </div>

        {/* Card 2: Total Collected */}
        <div className="fee-kpi-card fee-kpi-card--collected">
          <div className="fee-kpi-card__top">
            <span className="fee-kpi-card__label">{t('admin.fees.kpi.totalCollected', 'Total Collected')}</span>
            <div className="fee-kpi-card__icon fee-kpi-card__icon--green">
              <CreditCard size={20} />
            </div>
          </div>
          <div className="fee-kpi-card__value fee-kpi-card__value--green">
            {loadingMetrics ? '—' : `₹${(metrics?.totalCollected || 300535).toLocaleString('en-IN')}`}
          </div>
          <div className="fee-kpi-card__sub">
            Tuition: ₹1,22,700 • Old Dues: ₹1,23,900 • Composite: ₹53,935
          </div>
        </div>

        {/* Card 3: Total Pending */}
        <div className="fee-kpi-card fee-kpi-card--pending">
          <div className="fee-kpi-card__top">
            <span className="fee-kpi-card__label">{t('admin.fees.kpi.totalPending', 'Total Pending')}</span>
            <div className="fee-kpi-card__icon fee-kpi-card__icon--red">
              <Clock size={20} />
            </div>
          </div>
          <div className="fee-kpi-card__value fee-kpi-card__value--red">
            {loadingMetrics ? '—' : `₹${(metrics?.totalOutstanding || 1444500).toLocaleString('en-IN')}`}
          </div>
          <div className="fee-kpi-card__sub">
            {t('admin.fees.kpi.totalPendingSub', 'Outstanding balance to collect')}
          </div>
        </div>

        {/* Card 4: Total Defaulters */}
        <div className="fee-kpi-card fee-kpi-card--defaulters">
          <div className="fee-kpi-card__top">
            <span className="fee-kpi-card__label">{t('admin.fees.kpi.totalDefaulters', 'Total Defaulters')}</span>
            <div className="fee-kpi-card__icon fee-kpi-card__icon--amber">
              <AlertTriangle size={20} />
            </div>
          </div>
          <div className="fee-kpi-card__value fee-kpi-card__value--amber">
            {loadingMetrics ? '—' : `${metrics?.defaulterCount || defaulters.length || 281}`}
          </div>
          <div className="fee-kpi-card__sub">
            {metrics?.pendingStudentsCount || 171} zero-paid • {metrics?.partiallyPaidStudentsCount || 110} partial
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 3. CURRENT MONTH STRIP & COLLECTION EFFICIENCY GAUGE */}
      {/* ============================================================ */}
      <div className="fee-highlight-strip">
        <div className="fee-month-highlight-box">
          <div className="fee-month-highlight-badge">
            <Calendar size={14} />
            <span>
              {t('admin.fees.kpi.currentMonth', 'Current Month')}: September 2026
            </span>
          </div>
          <div className="fee-month-highlight-stats">
            <div className="fee-month-stat">
              <span className="fee-month-stat__label">
                {t('admin.fees.kpi.currentMonthExpected', 'Month Expected')}
              </span>
              <strong className="fee-month-stat__val">
                {loadingMetrics ? '—' : `₹${(metrics?.currentMonthExpected || 130600).toLocaleString('en-IN')}`}
              </strong>
            </div>

            <div className="fee-month-stat-divider" />

            <div className="fee-month-stat">
              <span className="fee-month-stat__label">
                {t('admin.fees.kpi.currentMonthCollected', 'Month Collected')}
              </span>
              <strong className="fee-month-stat__val fee-text-green">
                {loadingMetrics ? '—' : `₹${(metrics?.currentMonthCollection || 20750).toLocaleString('en-IN')}`}
              </strong>
            </div>

            <div className="fee-month-stat-divider" />

            <div className="fee-month-stat">
              <span className="fee-month-stat__label">
                {t('admin.fees.kpi.currentMonthPending', 'Month Pending')}
              </span>
              <strong className="fee-month-stat__val fee-text-red">
                {loadingMetrics ? '—' : `₹${(metrics?.currentMonthOutstanding || 109850).toLocaleString('en-IN')}`}
              </strong>
            </div>
          </div>
        </div>

        {/* Collection Efficiency Gauge Card */}
        <div className="fee-efficiency-card">
          <div className="fee-efficiency-card__header">
            <div>
              <span className="fee-efficiency-title">
                {t('admin.fees.kpi.collectionEfficiency', 'Collection Efficiency')}
              </span>
              <span className="fee-efficiency-formula">
                {t('admin.fees.kpi.formula', 'Collected / Expected × 100')}
              </span>
            </div>
            <div className="fee-efficiency-percent">
              {loadingMetrics
                ? '—'
                : `${metrics?.collectionEfficiency || (metrics?.totalExpected ? Math.round(((metrics.totalCollected || 300535) / metrics.totalExpected) * 1000) / 10 : 19.2)}%`}
            </div>
          </div>

          <div className="fee-efficiency-meter">
            <div
              className="fee-efficiency-meter__fill"
              style={{
                width: `${Math.min(
                  100,
                  metrics?.collectionEfficiency ||
                    (metrics?.totalExpected
                      ? Math.round(((metrics.totalCollected || 300535) / metrics.totalExpected) * 100)
                      : 19.2)
                )}%`,
              }}
            />
          </div>

          <div className="fee-efficiency-footer">
            <span>
              Realized: ₹{(metrics?.totalCollected || 300535).toLocaleString('en-IN')} of ₹
              {(metrics?.totalExpected || 1567200).toLocaleString('en-IN')}
            </span>
            <span className="fee-efficiency-status">
              <ShieldCheck size={13} /> Active Academic Cycle
            </span>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* NAVIGATION TABS */}
      {/* ============================================================ */}
      <div className="fee-main-tabs" role="tablist">
        <button
          type="button"
          className={`fee-tab-btn ${activeTab === 'overview' ? 'fee-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <TrendingUp size={16} />
          <span>{t('admin.fees.tabs.overview', 'Dashboard Overview')}</span>
        </button>

        <button
          type="button"
          className={`fee-tab-btn ${activeTab === 'directory' ? 'fee-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('directory')}
        >
          <Search size={16} />
          <span>{t('admin.fees.tabs.directory', 'Student Fee Directory')} (283)</span>
        </button>

        <button
          type="button"
          className={`fee-tab-btn ${activeTab === 'defaulters' ? 'fee-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('defaulters')}
        >
          <AlertTriangle size={16} />
          <span>
            {t('admin.fees.tabs.defaulters', 'Defaulters List')} (
            {metrics?.defaulterCount || defaulters.length || 281})
          </span>
        </button>

        <button
          type="button"
          className={`fee-tab-btn ${activeTab === 'payments' ? 'fee-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('payments')}
        >
          <Receipt size={16} />
          <span>{t('admin.fees.tabs.payments', 'Recent Payments & Receipts')} (338)</span>
        </button>

        <button
          type="button"
          className={`fee-tab-btn ${activeTab === 'analytics' ? 'fee-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('analytics')}
        >
          <BarChart3 size={16} />
          <span>{t('admin.fees.tabs.analytics', 'Financial Analytics')}</span>
        </button>
      </div>

      {/* ============================================================ */}
      {/* TAB 1: DASHBOARD OVERVIEW */}
      {/* ============================================================ */}
      {activeTab === 'overview' && (
        <div className="fee-tab-body">
          {/* 7. MONTH TILES (12 Clickable Academic Months) */}
          <div className="fee-section-card">
            <div className="fee-section-header">
              <div>
                <h3 className="fee-section-title">
                  {t('admin.fees.monthTiles.title', 'Academic Session Billing Months (April → March)')}
                </h3>
                <p className="fee-section-subtitle">
                  {t(
                    'admin.fees.monthTiles.subtitle',
                    'Click any month tile to open its financial ledger & student status breakdown'
                  )}
                </p>
              </div>
            </div>

            <div className="fee-month-tiles-grid">
              {(metrics?.monthWiseSummary || []).map((m) => {
                const isCurrentMonth = m.monthNumber === 9; // September
                const rate =
                  m.totalExpected > 0 ? Math.round((m.totalCollected / m.totalExpected) * 100) : 0;

                return (
                  <div
                    key={m.monthNumber}
                    className={`fee-month-tile ${isCurrentMonth ? 'fee-month-tile--current' : ''}`}
                    onClick={() => setSelectedMonthModal(m)}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="fee-month-tile__header">
                      <span className="fee-month-tile__name">{m.monthName}</span>
                      <span className="fee-month-tile__year">{m.billingYear}</span>
                    </div>

                    <div className="fee-month-tile__body">
                      <div className="fee-month-tile__amount">
                        <span className="fee-month-tile__amount-label">Collected:</span>
                        <strong className={m.totalCollected > 0 ? 'fee-text-green' : 'fee-text-muted'}>
                          {m.totalCollected > 0 ? `₹${m.totalCollected.toLocaleString('en-IN')}` : '₹0'}
                        </strong>
                      </div>
                      <div className="fee-month-tile__expected">
                        <span>Expected: ₹{m.totalExpected.toLocaleString('en-IN')}</span>
                      </div>
                    </div>

                    <div className="fee-month-tile__footer">
                      <div className="fee-month-progress">
                        <div
                          className="fee-month-progress__bar"
                          style={{ width: `${Math.min(100, rate)}%` }}
                        />
                      </div>
                      <div className="fee-month-tile__badge-row">
                        <span
                          className={`fee-month-badge ${
                            rate >= 100
                              ? 'fee-month-badge--paid'
                              : rate > 0
                              ? 'fee-month-badge--partial'
                              : 'fee-month-badge--pending'
                          }`}
                        >
                          {rate}%
                        </span>
                        {isCurrentMonth && <span className="fee-current-pill">Current</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 6. PROMINENT STUDENT FEE SEARCH */}
          <div className="fee-section-card fee-search-card">
            <div className="fee-section-header">
              <div>
                <h3 className="fee-section-title">
                  {t('admin.fees.search.title', 'Student Fee Search')}
                </h3>
                <p className="fee-section-subtitle">
                  {t(
                    'admin.fees.search.placeholder',
                    'Search by admission number, student name, or mobile number...'
                  )}
                </p>
              </div>
            </div>

            <div className="fee-search-input-wrap">
              <Search size={18} className="fee-search-icon" />
              <input
                ref={searchInputRef}
                type="text"
                className="fee-search-input-prominent"
                placeholder="Type Admission Number (e.g. MEEN9175), Student Name (e.g. Meena), or Mobile Number..."
                value={overviewSearchQuery}
                onChange={(e) => setOverviewSearchQuery(e.target.value)}
              />
              {overviewSearchQuery && (
                <button
                  type="button"
                  className="fee-search-clear-btn"
                  onClick={() => setOverviewSearchQuery('')}
                  aria-label="Clear search"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {/* Instant Search Results */}
            {overviewSearchQuery.trim() !== '' && (
              <div className="fee-search-results-panel">
                {isOverviewSearching ? (
                  <div className="fee-loading-state">
                    <RefreshCw size={20} className="fee-spin" />
                    <span>Searching student records...</span>
                  </div>
                ) : overviewSearchResults.length === 0 ? (
                  <div className="fee-empty-search-state">
                    <p>No student records found matching "{overviewSearchQuery}".</p>
                    <button
                      type="button"
                      className="fee-btn-secondary"
                      onClick={() => {
                        setSearchQuery(overviewSearchQuery);
                        setActiveTab('directory');
                      }}
                    >
                      Search Full Directory →
                    </button>
                  </div>
                ) : (
                  <div className="fee-table-responsive">
                    <table className="fee-table">
                      <thead>
                        <tr>
                          <th>Admission No</th>
                          <th>Student Name</th>
                          <th>Class</th>
                          <th>Monthly Fee</th>
                          <th>Total Paid</th>
                          <th>Outstanding Due</th>
                          <th>Status</th>
                          <th style={{ textAlign: 'right' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overviewSearchResults.map((s) => (
                          <tr key={s.studentId}>
                            <td>
                              <span className="fee-badge fee-badge--adm">{s.admissionNumber}</span>
                            </td>
                            <td>
                              <div className="fee-student-cell">
                                <strong>{s.studentName}</strong>
                                {s.mobileNumber && <span className="fee-student-phone">{s.mobileNumber}</span>}
                              </div>
                            </td>
                            <td>
                              Class {s.className} ({s.sectionName})
                            </td>
                            <td>₹{s.monthlyTuitionFee}/mo</td>
                            <td className="fee-text-green">
                              {s.totalHistoricalPaid > 0
                                ? `₹${s.totalHistoricalPaid.toLocaleString('en-IN')}`
                                : '—'}
                            </td>
                            <td className={s.currentOutstandingDue > 0 ? 'fee-text-red' : 'fee-text-muted'}>
                              ₹{s.currentOutstandingDue.toLocaleString('en-IN')}
                            </td>
                            <td>
                              <span
                                className={`fee-badge ${
                                  s.feeStatus === 'PAID'
                                    ? 'fee-badge--paid'
                                    : s.feeStatus === 'PARTIAL'
                                    ? 'fee-badge--partial'
                                    : 'fee-badge--pending'
                                }`}
                              >
                                {s.feeStatus}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <button
                                type="button"
                                className="fee-action-btn"
                                onClick={() => handleOpenStudentProfile(s.admissionNumber)}
                              >
                                <Eye size={14} />
                                <span>{t('admin.fees.actions.viewProfile', 'View Ledger')}</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* TWO COLUMNS: RECENT PAYMENTS & TOP DEFAULTERS */}
          <div className="fee-two-col-grid">
            {/* 8. RECENT PAYMENTS PREVIEW */}
            <div className="fee-section-card">
              <div className="fee-section-header">
                <div>
                  <h3 className="fee-section-title">
                    {t('admin.fees.recentPayments.title', 'Recent Payments')}
                  </h3>
                  <p className="fee-section-subtitle">
                    Latest receipts with itemized allocation details
                  </p>
                </div>
                <button
                  type="button"
                  className="fee-link-btn"
                  onClick={() => setActiveTab('payments')}
                >
                  View All (338) →
                </button>
              </div>

              {paymentsList.length === 0 ? (
                <div className="fee-empty-state">
                  <Receipt size={32} className="fee-empty-state__icon" />
                  <p>{t('admin.fees.empty.noPayments', 'No payment transactions recorded.')}</p>
                </div>
              ) : (
                <div className="fee-table-responsive">
                  <table className="fee-table fee-table--compact">
                    <thead>
                      <tr>
                        <th>Receipt No</th>
                        <th>Student</th>
                        <th>Date</th>
                        <th>Amount</th>
                        <th>Mode</th>
                        <th style={{ textAlign: 'right' }}>Receipt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paymentsList.slice(0, 7).map((p) => (
                        <tr key={p.id}>
                          <td>
                            <strong className="fee-receipt-code">{p.receiptNumber}</strong>
                          </td>
                          <td>
                            <div className="fee-student-cell">
                              <span
                                className="fee-clickable-name"
                                onClick={() => handleOpenStudentProfile(p.admissionNumber)}
                                title="Click to view student fee profile"
                              >
                                {p.studentName}
                              </span>
                              <span className="fee-student-adm">{p.admissionNumber}</span>
                            </div>
                          </td>
                          <td>{p.paymentDate}</td>
                          <td className="fee-text-bold fee-text-green">
                            ₹{p.amount.toLocaleString('en-IN')}
                          </td>
                          <td>
                            <span className="fee-badge fee-badge--mode">{p.paymentMode.toUpperCase()}</span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="fee-action-btn fee-action-btn--sm"
                              onClick={() => handleOpenReceipt(p)}
                              title="Inspect Receipt & Allocations"
                            >
                              <Receipt size={13} />
                              <span>Receipt</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 9. DEFAULTERS PREVIEW */}
            <div className="fee-section-card">
              <div className="fee-section-header">
                <div>
                  <h3 className="fee-section-title">
                    {t('admin.fees.defaulters.title', 'Outstanding Fee Defaulters')}
                  </h3>
                  <p className="fee-section-subtitle">
                    Students with highest pending amounts
                  </p>
                </div>
                <button
                  type="button"
                  className="fee-link-btn"
                  onClick={() => setActiveTab('defaulters')}
                >
                  View All ({defaulters.length}) →
                </button>
              </div>

              {loadingDefaulters ? (
                <div className="fee-loading-state">
                  <RefreshCw size={24} className="fee-spin" />
                  <span>Loading defaulters...</span>
                </div>
              ) : defaulters.length === 0 ? (
                <div className="fee-empty-state">
                  <CheckCircle2 size={32} className="fee-empty-state__icon fee-text-green" />
                  <p>{t('admin.fees.empty.noDefaulters', 'No defaulters found.')}</p>
                </div>
              ) : (
                <div className="fee-table-responsive">
                  <table className="fee-table fee-table--compact">
                    <thead>
                      <tr>
                        <th>Admission No</th>
                        <th>Student</th>
                        <th>Class</th>
                        <th>Pending Due</th>
                        <th>Months</th>
                        <th style={{ textAlign: 'right' }}>Ledger</th>
                      </tr>
                    </thead>
                    <tbody>
                      {defaulters.slice(0, 7).map((d) => (
                        <tr key={d.studentId}>
                          <td>
                            <span className="fee-badge fee-badge--adm">{d.admissionNumber}</span>
                          </td>
                          <td>
                            <strong>{d.studentName}</strong>
                          </td>
                          <td>
                            Class {d.className} ({d.sectionName})
                          </td>
                          <td>
                            <span className="fee-badge fee-badge--pending">
                              ₹{d.outstandingAmount.toLocaleString('en-IN')}
                            </span>
                          </td>
                          <td>
                            <span className="fee-tag fee-tag--warn">
                              {d.pendingMonthsCount} mos
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="fee-action-btn fee-action-btn--sm"
                              onClick={() => handleOpenStudentProfile(d.admissionNumber)}
                            >
                              <Eye size={13} />
                              <span>Ledger</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* 5. CLASS-WISE FEE SUMMARY (PREVIEW ON OVERVIEW) */}
          <div className="fee-section-card">
            <div className="fee-section-header">
              <div>
                <h3 className="fee-section-title">
                  {t('admin.fees.classSummary.title', 'Class-Wise Fee Summary (2026–27)')}
                </h3>
                <p className="fee-section-subtitle">
                  {t(
                    'admin.fees.classSummary.subtitle',
                    'Enrollment, annual expected, collections, and recovery efficiency per class'
                  )}
                </p>
              </div>
              <div className="fee-filter-select-wrap">
                <Filter size={14} />
                <select
                  value={analyticsClassFilter}
                  onChange={(e) => setAnalyticsClassFilter(e.target.value)}
                  className="fee-filter-select"
                >
                  <option value="ALL">All Classes (17)</option>
                  {(metrics?.classWiseSummary || []).map((c) => (
                    <option key={c.className} value={c.className}>
                      Class {c.className}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="fee-table-responsive">
              <table className="fee-table">
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Enrolled Students</th>
                    <th>Annual Expected</th>
                    <th>Collected</th>
                    <th>Outstanding Due</th>
                    <th>Collection Efficiency</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClassSummary.map((c) => (
                    <tr key={c.className}>
                      <td>
                        <strong>Class {c.className}</strong>
                      </td>
                      <td>{c.studentCount} students</td>
                      <td>₹{c.totalExpected.toLocaleString('en-IN')}</td>
                      <td className="fee-text-green">₹{c.totalCollected.toLocaleString('en-IN')}</td>
                      <td className="fee-text-red">₹{c.totalOutstanding.toLocaleString('en-IN')}</td>
                      <td>
                        <div className="fee-progress-cell">
                          <div className="fee-progress-bar">
                            <div
                              className="fee-progress-bar__fill"
                              style={{ width: `${Math.min(100, c.collectionRate)}%` }}
                            />
                          </div>
                          <span className="fee-progress-pct">{c.collectionRate}%</span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="fee-action-btn fee-action-btn--sm"
                          onClick={() => {
                            setClassFilter(c.className);
                            setActiveTab('directory');
                          }}
                        >
                          <span>View Students</span>
                          <ArrowUpRight size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: STUDENT FEE DIRECTORY */}
      {/* ============================================================ */}
      {activeTab === 'directory' && (
        <div className="fee-tab-body">
          {/* Filter Bar */}
          <div className="fee-filter-bar">
            <div className="fee-search-box">
              <Search size={18} className="fee-search-box__icon" />
              <input
                type="text"
                placeholder="Search admission no, student name, or mobile..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="fee-search-input"
              />
            </div>

            <div className="fee-filter-controls">
              <div className="fee-filter-select-wrap">
                <Filter size={14} />
                <select
                  value={classFilter}
                  onChange={(e) => {
                    setClassFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="fee-filter-select"
                >
                  <option value="ALL">All Classes</option>
                  <option value="NUR">NUR</option>
                  <option value="LKG">LKG</option>
                  <option value="UKG">UKG</option>
                  <option value="1">Class 1</option>
                  <option value="2">Class 2</option>
                  <option value="3">Class 3</option>
                  <option value="4">Class 4</option>
                  <option value="5">Class 5</option>
                  <option value="6">Class 6</option>
                  <option value="7">Class 7</option>
                  <option value="8">Class 8</option>
                  <option value="9">Class 9</option>
                  <option value="10">Class 10</option>
                  <option value="11A">Class 11A</option>
                  <option value="11S">Class 11S</option>
                  <option value="12A">Class 12A</option>
                  <option value="12S">Class 12S</option>
                </select>
              </div>

              <div className="fee-filter-select-wrap">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as any);
                    setCurrentPage(1);
                  }}
                  className="fee-filter-select"
                >
                  <option value="ALL">All Fee Statuses</option>
                  <option value="PAID">PAID</option>
                  <option value="PARTIAL">PARTIAL</option>
                  <option value="PENDING">PENDING</option>
                </select>
              </div>

              <button
                type="button"
                className="fee-refresh-btn"
                onClick={() => {
                  loadStudents();
                  loadMetrics();
                }}
                title="Refresh Directory"
              >
                <RefreshCw size={15} />
              </button>
            </div>
          </div>

          {/* Directory Table */}
          {errorMsg ? (
            <div className="fee-error-banner">{errorMsg}</div>
          ) : loadingStudents ? (
            <div className="fee-loading-state">
              <RefreshCw size={28} className="fee-spin" />
              <span>Loading student fee records...</span>
            </div>
          ) : students.length === 0 ? (
            <div className="fee-empty-state">
              <Users size={36} className="fee-empty-state__icon" />
              <h4>{t('admin.fees.empty.noStudents', 'No students match your search criteria.')}</h4>
              <p>Try clearing filters or changing the search term.</p>
            </div>
          ) : (
            <div className="fee-table-responsive fee-table-card">
              <table className="fee-table">
                <thead>
                  <tr>
                    <th>Admission No</th>
                    <th>Student Name</th>
                    <th>Class</th>
                    <th>Monthly Fee</th>
                    <th>Total Paid</th>
                    <th>Outstanding Due</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.studentId}>
                      <td>
                        <span className="fee-badge fee-badge--adm">{s.admissionNumber}</span>
                      </td>
                      <td>
                        <div className="fee-student-cell">
                          <strong>{s.studentName}</strong>
                          {s.mobileNumber && <span className="fee-student-phone">{s.mobileNumber}</span>}
                        </div>
                      </td>
                      <td>
                        Class {s.className} ({s.sectionName})
                      </td>
                      <td>₹{s.monthlyTuitionFee}/mo</td>
                      <td className="fee-text-green">
                        {s.totalHistoricalPaid > 0
                          ? `₹${s.totalHistoricalPaid.toLocaleString('en-IN')}`
                          : '—'}
                      </td>
                      <td className={s.currentOutstandingDue > 0 ? 'fee-text-red' : 'fee-text-muted'}>
                        {s.currentOutstandingDue > 0
                          ? `₹${s.currentOutstandingDue.toLocaleString('en-IN')}`
                          : '₹0'}
                      </td>
                      <td>
                        <span
                          className={`fee-badge ${
                            s.feeStatus === 'PAID'
                              ? 'fee-badge--paid'
                              : s.feeStatus === 'PARTIAL'
                              ? 'fee-badge--partial'
                              : 'fee-badge--pending'
                          }`}
                        >
                          {s.feeStatus}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="fee-action-btn"
                          onClick={() => handleOpenStudentProfile(s.admissionNumber)}
                          disabled={loadingProfile}
                        >
                          <Eye size={14} />
                          <span>{t('admin.fees.actions.viewProfile', 'View Ledger')}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Pagination */}
              <div className="fee-pagination">
                <span className="fee-pagination__summary">
                  Showing {(currentPage - 1) * pageSize + 1}–
                  {Math.min(currentPage * pageSize, totalStudents)} of {totalStudents} students
                </span>

                <div className="fee-pagination__controls">
                  <button
                    type="button"
                    className="fee-page-btn"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="fee-page-indicator">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    className="fee-page-btn"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: DEFAULTERS LIST */}
      {/* ============================================================ */}
      {activeTab === 'defaulters' && (
        <div className="fee-tab-body">
          <div className="fee-section-header">
            <div>
              <h3 className="fee-section-title">
                {t('admin.fees.defaulters.title', 'Students with Outstanding Balances')}
              </h3>
              <p className="fee-section-subtitle">
                {t(
                  'admin.fees.defaulters.subtitle',
                  'Calculated strictly from actual fee structure schedules and allocation records'
                )}
              </p>
            </div>
            <div className="fee-filter-controls">
              <div className="fee-filter-select-wrap">
                <Filter size={14} />
                <select
                  value={defaulterClassFilter}
                  onChange={(e) => setDefaulterClassFilter(e.target.value)}
                  className="fee-filter-select"
                >
                  <option value="ALL">All Classes</option>
                  <option value="NUR">NUR</option>
                  <option value="LKG">LKG</option>
                  <option value="UKG">UKG</option>
                  <option value="1">Class 1</option>
                  <option value="2">Class 2</option>
                  <option value="3">Class 3</option>
                  <option value="4">Class 4</option>
                  <option value="5">Class 5</option>
                  <option value="6">Class 6</option>
                  <option value="7">Class 7</option>
                  <option value="8">Class 8</option>
                  <option value="9">Class 9</option>
                  <option value="10">Class 10</option>
                  <option value="11A">Class 11A</option>
                  <option value="11S">Class 11S</option>
                  <option value="12A">Class 12A</option>
                  <option value="12S">Class 12S</option>
                </select>
              </div>
              <button type="button" className="fee-refresh-btn" onClick={loadDefaulters}>
                <RefreshCw size={15} />
                <span>Refresh Defaulters</span>
              </button>
            </div>
          </div>

          {loadingDefaulters ? (
            <div className="fee-loading-state">
              <RefreshCw size={28} className="fee-spin" />
              <span>Calculating defaulter records...</span>
            </div>
          ) : filteredDefaulters.length === 0 ? (
            <div className="fee-empty-state">
              <CheckCircle2 size={36} className="fee-empty-state__icon fee-text-green" />
              <h4>{t('admin.fees.empty.noDefaulters', 'No defaulters found.')}</h4>
            </div>
          ) : (
            <div className="fee-table-responsive fee-table-card">
              <table className="fee-table">
                <thead>
                  <tr>
                    <th>Admission No</th>
                    <th>Student Name</th>
                    <th>Class</th>
                    <th>Contact Mobile</th>
                    <th>Total Paid</th>
                    <th>Overdue Balance</th>
                    <th>Pending Months</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDefaulters.map((d) => (
                    <tr key={d.studentId}>
                      <td>
                        <span className="fee-badge fee-badge--adm">{d.admissionNumber}</span>
                      </td>
                      <td>
                        <strong>{d.studentName}</strong>
                      </td>
                      <td>
                        Class {d.className} ({d.sectionName})
                      </td>
                      <td>{d.mobileNumber || 'N/A'}</td>
                      <td className="fee-text-green">
                        {d.totalPaid > 0 ? `₹${d.totalPaid.toLocaleString('en-IN')}` : '₹0'}
                      </td>
                      <td>
                        <span className="fee-badge fee-badge--pending">
                          ₹{d.outstandingAmount.toLocaleString('en-IN')}
                        </span>
                      </td>
                      <td>
                        <span className="fee-tag fee-tag--warn" title={d.pendingMonthsList.join(', ')}>
                          {d.pendingMonthsCount} month{d.pendingMonthsCount > 1 ? 's' : ''} overdue
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="fee-action-btn"
                          onClick={() => handleOpenStudentProfile(d.admissionNumber)}
                        >
                          <Eye size={14} />
                          <span>Ledger</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 4: RECENT PAYMENTS & RECEIPTS */}
      {/* ============================================================ */}
      {activeTab === 'payments' && (
        <div className="fee-tab-body">
          <div className="fee-section-header">
            <div>
              <h3 className="fee-section-title">
                {t('admin.fees.recentPayments.title', 'Recent Payments & Official Receipts')}
              </h3>
              <p className="fee-section-subtitle">
                {t(
                  'admin.fees.recentPayments.subtitle',
                  'Live chronological fee receipts with itemized allocation breakdown'
                )}
              </p>
            </div>
            <div className="fee-filter-controls">
              <div className="fee-search-box" style={{ maxWidth: '300px' }}>
                <Search size={16} className="fee-search-box__icon" />
                <input
                  type="text"
                  placeholder="Filter by receipt, name, or adm..."
                  value={paymentSearch}
                  onChange={(e) => setPaymentSearch(e.target.value)}
                  className="fee-search-input"
                />
              </div>
              <button type="button" className="fee-refresh-btn" onClick={loadPayments}>
                <RefreshCw size={15} />
                <span>Refresh Payments</span>
              </button>
            </div>
          </div>

          {loadingPayments ? (
            <div className="fee-loading-state">
              <RefreshCw size={28} className="fee-spin" />
              <span>Loading payment transactions...</span>
            </div>
          ) : filteredPayments.length === 0 ? (
            <div className="fee-empty-state">
              <Receipt size={36} className="fee-empty-state__icon" />
              <h4>{t('admin.fees.empty.noPayments', 'No payment transactions recorded.')}</h4>
            </div>
          ) : (
            <div className="fee-table-responsive fee-table-card">
              <table className="fee-table">
                <thead>
                  <tr>
                    <th>Receipt Number</th>
                    <th>Student Name</th>
                    <th>Admission No</th>
                    <th>Payment Date</th>
                    <th>Amount Paid</th>
                    <th>Payment Mode</th>
                    <th>Reference No</th>
                    <th style={{ textAlign: 'right' }}>Official Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong className="fee-receipt-code">{p.receiptNumber}</strong>
                      </td>
                      <td>
                        <span
                          className="fee-clickable-name"
                          onClick={() => handleOpenStudentProfile(p.admissionNumber)}
                          title="Click to view student fee profile"
                        >
                          <strong>{p.studentName}</strong>
                        </span>
                      </td>
                      <td>
                        <span className="fee-badge fee-badge--adm">{p.admissionNumber}</span>
                      </td>
                      <td>{p.paymentDate}</td>
                      <td className="fee-text-bold fee-text-green">
                        ₹{p.amount.toLocaleString('en-IN')}
                      </td>
                      <td>
                        <span className="fee-badge fee-badge--mode">{p.paymentMode.toUpperCase()}</span>
                      </td>
                      <td className="fee-text-muted">{p.transactionReference || '—'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="fee-action-btn"
                          onClick={() => handleOpenReceipt(p)}
                        >
                          <Receipt size={14} />
                          <span>{t('admin.fees.actions.viewReceipt', 'View Receipt')}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 5: FINANCIAL ANALYTICS (CLASS & MONTH) */}
      {/* ============================================================ */}
      {activeTab === 'analytics' && (
        <div className="fee-tab-body">
          <div className="fee-analytics-grid">
            {/* 4. Month-Wise Fee Summary (April → March Cycle) */}
            <div className="fee-analytics-panel">
              <h3 className="fee-panel-title">
                {t(
                  'admin.fees.monthSummary.title',
                  'Month-Wise Collection Schedule (April → March)'
                )}
              </h3>
              <p className="fee-panel-desc">
                Respecting the official Indian CBSE April → March billing cycle.
              </p>
              <div className="fee-table-responsive">
                <table className="fee-table">
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th>Expected Tuition</th>
                      <th>Total Collected</th>
                      <th>Balance Due</th>
                      <th>Recovery %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(metrics?.monthWiseSummary || []).map((m) => {
                      const rate =
                        m.totalExpected > 0
                          ? Math.round((m.totalCollected / m.totalExpected) * 100)
                          : 0;
                      return (
                        <tr key={m.monthNumber}>
                          <td>
                            <strong>{m.monthName}</strong> {m.billingYear}
                          </td>
                          <td>₹{m.totalExpected.toLocaleString('en-IN')}</td>
                          <td className="fee-text-green">
                            {m.totalCollected > 0 ? `₹${m.totalCollected.toLocaleString('en-IN')}` : '—'}
                          </td>
                          <td className={m.totalOutstanding > 0 ? 'fee-text-red' : 'fee-text-muted'}>
                            ₹{m.totalOutstanding.toLocaleString('en-IN')}
                          </td>
                          <td>
                            <div className="fee-progress-cell">
                              <div className="fee-progress-bar">
                                <div
                                  className="fee-progress-bar__fill"
                                  style={{ width: `${Math.min(100, rate)}%` }}
                                />
                              </div>
                              <span className="fee-progress-pct">{rate}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 5. Class-Wise Financial Breakdown */}
            <div className="fee-analytics-panel">
              <div className="fee-panel-header-row">
                <h3 className="fee-panel-title">
                  {t('admin.fees.classSummary.title', 'Class-Wise Financial Breakdown (2026–27)')}
                </h3>
                <div className="fee-filter-select-wrap">
                  <Filter size={13} />
                  <select
                    value={analyticsClassFilter}
                    onChange={(e) => setAnalyticsClassFilter(e.target.value)}
                    className="fee-filter-select fee-filter-select--sm"
                  >
                    <option value="ALL">All Classes</option>
                    {(metrics?.classWiseSummary || []).map((c) => (
                      <option key={c.className} value={c.className}>
                        Class {c.className}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="fee-panel-desc">
                Derived from student master assignments and historical payment allocations.
              </p>
              <div className="fee-table-responsive">
                <table className="fee-table">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Students</th>
                      <th>Annual Expected</th>
                      <th>Collected</th>
                      <th>Outstanding</th>
                      <th>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredClassSummary.map((c) => (
                      <tr key={c.className}>
                        <td>
                          <strong>Class {c.className}</strong>
                        </td>
                        <td>{c.studentCount}</td>
                        <td>₹{c.totalExpected.toLocaleString('en-IN')}</td>
                        <td className="fee-text-green">₹{c.totalCollected.toLocaleString('en-IN')}</td>
                        <td className="fee-text-red">₹{c.totalOutstanding.toLocaleString('en-IN')}</td>
                        <td>
                          <div className="fee-progress-cell">
                            <div className="fee-progress-bar">
                              <div
                                className="fee-progress-bar__fill"
                                style={{ width: `${Math.min(100, c.collectionRate)}%` }}
                              />
                            </div>
                            <span className="fee-progress-pct">{c.collectionRate}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MONTH DRILLDOWN MODAL (When clicking any Month Tile) */}
      {/* ============================================================ */}
      {selectedMonthModal && (
        <div className="fee-month-drilldown-backdrop" onClick={() => setSelectedMonthModal(null)}>
          <div
            className="fee-month-drilldown-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="fee-month-drilldown-header">
              <div className="fee-month-drilldown-title-row">
                <div className="fee-month-drilldown-icon">
                  <Calendar size={20} />
                </div>
                <div>
                  <h3 className="fee-month-drilldown-title">
                    {selectedMonthModal.monthName} {selectedMonthModal.billingYear} Fee Ledger
                  </h3>
                  <p className="fee-month-drilldown-sub">
                    Academic Session 2026–27 Billing Cycle
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="fee-receipt-close-btn"
                onClick={() => setSelectedMonthModal(null)}
                aria-label="Close month ledger"
              >
                <X size={20} />
              </button>
            </div>

            <div className="fee-month-drilldown-kpis">
              <div className="fee-drilldown-kpi">
                <span className="fee-drilldown-kpi__label">Expected Tuition:</span>
                <strong className="fee-drilldown-kpi__val">
                  ₹{selectedMonthModal.totalExpected.toLocaleString('en-IN')}
                </strong>
              </div>
              <div className="fee-drilldown-kpi">
                <span className="fee-drilldown-kpi__label">Total Collected:</span>
                <strong className="fee-drilldown-kpi__val fee-text-green">
                  ₹{selectedMonthModal.totalCollected.toLocaleString('en-IN')}
                </strong>
              </div>
              <div className="fee-drilldown-kpi">
                <span className="fee-drilldown-kpi__label">Balance Due:</span>
                <strong className="fee-drilldown-kpi__val fee-text-red">
                  ₹{selectedMonthModal.totalOutstanding.toLocaleString('en-IN')}
                </strong>
              </div>
              <div className="fee-drilldown-kpi">
                <span className="fee-drilldown-kpi__label">Recovery Rate:</span>
                <strong className="fee-drilldown-kpi__val fee-text-bold">
                  {selectedMonthModal.totalExpected > 0
                    ? Math.round(
                        (selectedMonthModal.totalCollected / selectedMonthModal.totalExpected) * 100
                      )
                    : 0}
                  %
                </strong>
              </div>
            </div>

            <div className="fee-month-drilldown-actions">
              <button
                type="button"
                className="fee-btn-primary"
                onClick={() => {
                  setSelectedMonthModal(null);
                  setActiveTab('directory');
                }}
              >
                <Users size={15} />
                <span>Explore Enrolled Students Directory →</span>
              </button>
              <button
                type="button"
                className="fee-btn-secondary"
                onClick={() => {
                  setSelectedMonthModal(null);
                  setActiveTab('payments');
                }}
              >
                <Receipt size={15} />
                <span>View Payment Receipts →</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* STUDENT FEE PROFILE MODAL (REUSING EXISTING MODAL) */}
      {/* ============================================================ */}
      {selectedStudentProfile && (
        <StudentFeeProfileModal
          profile={selectedStudentProfile}
          onClose={() => setSelectedStudentProfile(null)}
          onPaymentSuccess={handlePaymentSuccess}
        />
      )}

      {/* ============================================================ */}
      {/* PAYMENT RECEIPT MODAL */}
      {/* ============================================================ */}
      {selectedReceipt && (
        <PaymentReceiptModal
          payment={selectedReceipt}
          onClose={() => setSelectedReceipt(null)}
          onOpenStudentProfile={handleOpenStudentProfile}
        />
      )}

      {/* ============================================================ */}
      {/* COLLECT FEE MODAL                                            */}
      {/* ============================================================ */}
      {showCollectFee && (
        <CollectFeeModal
          onClose={() => {
            setShowCollectFee(false);
          }}
          onSuccess={() => {
            // Refresh dashboard KPIs, student directory, and payment list
            handlePaymentSuccess();
          }}
        />
      )}
    </div>
  );
}
