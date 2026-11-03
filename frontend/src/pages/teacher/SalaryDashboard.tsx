// ============================================
// JPID PUBLIC SCHOOL — Teacher: Salary Dashboard
// ============================================
// Displays monthly salary, total present days, and total leave days.
// Basic layout preview; actual salary calculations implemented later.
// ============================================

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CreditCard,
  CalendarCheck,
  CalendarX,
  Calendar,
  Download,
  AlertCircle,
  FileText,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/common/ui/Button';
import './TeacherPages.css';

interface PayslipItem {
  month: string;
  year: number;
  presentDays: number;
  leaveDays: number;
  grossAmount: number;
  deductions: number;
  netAmount: number;
  status: 'Paid' | 'Processing';
}

const SAMPLE_PAYSLIPS: PayslipItem[] = [
  { month: 'October', year: 2026, presentDays: 24, leaveDays: 2, grossAmount: 32000, deductions: 2400, netAmount: 29600, status: 'Paid' },
  { month: 'September', year: 2026, presentDays: 25, leaveDays: 1, grossAmount: 32000, deductions: 2400, netAmount: 29600, status: 'Paid' },
  { month: 'August', year: 2026, presentDays: 23, leaveDays: 3, grossAmount: 32000, deductions: 2400, netAmount: 29600, status: 'Paid' },
  { month: 'July', year: 2026, presentDays: 26, leaveDays: 0, grossAmount: 32000, deductions: 2400, netAmount: 29600, status: 'Paid' },
];

export function SalaryDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState('October 2026');

  // Core metrics requested by specification
  const currentMonthlySalary = 32000;
  const currentPresentDays = 24;
  const currentLeaveDays = 2;
  const currentDeductions = 2400;
  const currentNetPay = currentMonthlySalary - currentDeductions;

  return (
    <div className="teacher-page page-container">
      {/* Header */}
      <div className="teacher-page__header">
        <div>
          <div className="teacher-page__badge">
            <Sparkles size={14} />
            <span>{t('teacher.badge', 'Teacher Portal')}</span>
          </div>
          <h1 className="teacher-page__title">
            {t('teacher.salary.title', 'Salary & Compensation Dashboard')}
          </h1>
          <p className="teacher-page__subtitle">
            {t('teacher.salary.subtitle', 'Review your monthly salary, attendance records, and payslip history.')}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <select
            className="teacher-toolbar__select"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
          >
            <option value="November 2026">November 2026 (Current)</option>
            <option value="October 2026">October 2026</option>
            <option value="September 2026">September 2026</option>
            <option value="August 2026">August 2026</option>
          </select>
        </div>
      </div>

      {/* Notice Banner */}
      <div className="teacher-page__notice" role="status">
        <AlertCircle size={18} style={{ flexShrink: 0 }} />
        <span>
          {t(
            'teacher.salary.phaseNotice',
            'Phase Preview: Basic salary layout initialized. Live biometric payroll calculation, tax forms, and instant bank disbursement ledger will be enabled in the next phase.'
          )}
        </span>
      </div>

      {/* Required Key Metrics Cards: Monthly Salary, Total Present Days, Total Leave Days */}
      <div className="teacher-metrics-grid">
        {/* Metric 1: Monthly Salary */}
        <div className="teacher-metric-card">
          <div className="teacher-metric-card__icon teacher-metric-card__icon--salary">
            <CreditCard size={26} />
          </div>
          <div className="teacher-metric-card__content">
            <div className="teacher-metric-card__label">{t('teacher.salary.monthlySalary', 'Monthly Salary')}</div>
            <div className="teacher-metric-card__value" style={{ color: '#16a34a' }}>
              ₹{currentMonthlySalary.toLocaleString('en-IN')}
            </div>
            <div className="teacher-metric-card__meta">Scale: Grade Pay II • Net: ₹{currentNetPay.toLocaleString('en-IN')}</div>
          </div>
        </div>

        {/* Metric 2: Total Present Days */}
        <div className="teacher-metric-card">
          <div className="teacher-metric-card__icon teacher-metric-card__icon--present">
            <CalendarCheck size={26} />
          </div>
          <div className="teacher-metric-card__content">
            <div className="teacher-metric-card__label">{t('teacher.salary.presentDays', 'Total Present Days')}</div>
            <div className="teacher-metric-card__value" style={{ color: '#0284c7' }}>
              {currentPresentDays} <span style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--color-text-muted)' }}>days</span>
            </div>
            <div className="teacher-metric-card__meta">Out of 26 working days in {selectedMonth}</div>
          </div>
        </div>

        {/* Metric 3: Total Leave Days */}
        <div className="teacher-metric-card">
          <div className="teacher-metric-card__icon teacher-metric-card__icon--leave">
            <CalendarX size={26} />
          </div>
          <div className="teacher-metric-card__content">
            <div className="teacher-metric-card__label">{t('teacher.salary.leaveDays', 'Total Leave Days')}</div>
            <div className="teacher-metric-card__value" style={{ color: '#d97706' }}>
              {currentLeaveDays} <span style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--color-text-muted)' }}>days</span>
            </div>
            <div className="teacher-metric-card__meta">Paid Casual Leave: 2 taken • 10 remaining</div>
          </div>
        </div>
      </div>

      {/* Salary Overview & Compensation Breakdown */}
      <div className="teacher-card">
        <div className="teacher-card__header">
          <h2 className="teacher-card__title">
            <TrendingUp size={20} />
            <span>{t('teacher.salary.breakdownTitle', 'Estimated Salary Structure & Allowances')} ({selectedMonth})</span>
          </h2>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
            Faculty: <strong>{user?.name}</strong> • {user?.teacherRecord?.designation || 'Teacher'}
          </span>
        </div>

        <table className="salary-breakdown-table">
          <tbody>
            <tr>
              <td>Basic Pay</td>
              <td className="amount">₹24,000</td>
            </tr>
            <tr>
              <td>Dearness Allowance (DA - 15%)</td>
              <td className="amount">+ ₹3,600</td>
            </tr>
            <tr>
              <td>House Rent Allowance (HRA - 10%)</td>
              <td className="amount">+ ₹2,400</td>
            </tr>
            <tr>
              <td>Academic & Special Teaching Allowance</td>
              <td className="amount">+ ₹2,000</td>
            </tr>
            <tr style={{ color: 'var(--color-text-muted)' }}>
              <td>Gross Monthly Earnings</td>
              <td className="amount" style={{ color: 'var(--color-text-main)' }}>₹32,000</td>
            </tr>
            <tr style={{ color: '#ef4444' }}>
              <td>Employee Provident Fund (EPF - 12% on Basic)</td>
              <td className="amount" style={{ color: '#ef4444' }}>- ₹2,150</td>
            </tr>
            <tr style={{ color: '#ef4444' }}>
              <td>Professional Tax (State)</td>
              <td className="amount" style={{ color: '#ef4444' }}>- ₹250</td>
            </tr>
            <tr className="total-row">
              <td>Net Take-Home Salary</td>
              <td className="amount">₹{currentNetPay.toLocaleString('en-IN')}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Recent Payslips Ledger */}
      <div className="teacher-card">
        <div className="teacher-card__header">
          <h2 className="teacher-card__title">
            <FileText size={20} />
            <span>{t('teacher.salary.recentPayslips', 'Recent Monthly Payslips')}</span>
          </h2>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)' }}>
            Academic Session 2026–27
          </span>
        </div>

        <div className="teacher-table-wrap">
          <table className="teacher-table">
            <thead>
              <tr>
                <th>Billing Period</th>
                <th>Present Days</th>
                <th>Leave Days</th>
                <th>Gross Salary</th>
                <th>Deductions</th>
                <th>Net Disbursed</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Slip Document</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_PAYSLIPS.map((p, idx) => (
                <tr key={idx}>
                  <td>
                    <strong>{p.month} {p.year}</strong>
                  </td>
                  <td>{p.presentDays} days</td>
                  <td>{p.leaveDays} days</td>
                  <td>₹{p.grossAmount.toLocaleString('en-IN')}</td>
                  <td style={{ color: '#ef4444' }}>₹{p.deductions.toLocaleString('en-IN')}</td>
                  <td>
                    <strong style={{ color: '#16a34a' }}>₹{p.netAmount.toLocaleString('en-IN')}</strong>
                  </td>
                  <td>
                    <span
                      style={{
                        display: 'inline-flex',
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        background: 'hsla(142, 71%, 45%, 0.15)',
                        color: '#16a34a',
                      }}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => alert(`Payslip for ${p.month} ${p.year} layout initialized.`)}
                    >
                      <Download size={14} />
                      <span>Download</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

