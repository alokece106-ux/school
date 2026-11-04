// ============================================
// JPID PUBLIC SCHOOL — Teacher: Salary Dashboard
// ============================================
// Teacher Portal: Salary & Compensation Dashboard.
// Clean Coming Soon layout adhering to specification.
// ============================================

import { useTranslation } from 'react-i18next';
import {
  Sparkles,
  Clock,
  ShieldCheck,
  Receipt,
  Building2,
  CalendarCheck2,
} from 'lucide-react';
import './TeacherPages.css';

export function SalaryDashboard() {
  const { t } = useTranslation();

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
            {t('teacher.nav.salaryDashboard', 'Salary Dashboard')}
          </h1>
          <p className="teacher-page__subtitle">
            {t(
              'teacher.salary.subtitle',
              'Review your monthly salary, attendance records, and payslip history.'
            )}
          </p>
        </div>
      </div>

      {/* Clean Coming Soon Card */}
      <div
        className="teacher-card"
        style={{
          textAlign: 'center',
          padding: '48px 24px',
          borderRadius: 'var(--radius-xl)',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'hsla(42, 78%, 55%, 0.15)',
            color: 'var(--color-accent-dark, #b48512)',
            marginBottom: '16px',
          }}
        >
          <Clock size={32} />
        </div>

        <h2
          style={{
            fontSize: '1.75rem',
            fontWeight: 700,
            color: 'var(--color-text-main)',
            marginBottom: '8px',
          }}
        >
          {t('teacher.salary.comingSoonTitle', 'Coming Soon')}
        </h2>

        <p
          style={{
            maxWidth: '560px',
            margin: '0 auto 32px',
            color: 'var(--color-text-muted)',
            fontSize: '1rem',
            lineHeight: 1.6,
          }}
        >
          {t(
            'teacher.salary.comingSoonDesc',
            'The Teacher Salary & Compensation Dashboard is currently under development. Verified monthly payslips, attendance-linked compensation statements, and tax summaries will be activated here in an upcoming release.'
          )}
        </p>

        {/* Feature Highlights Preview Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '16px',
            maxWidth: '740px',
            margin: '0 auto 32px',
            textAlign: 'left',
          }}
        >
          <div
            style={{
              padding: '16px',
              background: 'var(--color-surface-alt)',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--color-border)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
              <Receipt size={20} style={{ color: 'var(--color-secondary)' }} />
              <strong style={{ fontSize: '0.9375rem', color: 'var(--color-text-main)' }}>
                {t('teacher.salary.feature1Title', 'Official Payslips')}
              </strong>
            </div>
            <p style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', margin: 0 }}>
              {t(
                'teacher.salary.feature1Desc',
                'Download verified digital payslips with full breakdown of allowances.'
              )}
            </p>
          </div>

          <div
            style={{
              padding: '16px',
              background: 'var(--color-surface-alt)',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--color-border)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
              <CalendarCheck2 size={20} style={{ color: '#16a34a' }} />
              <strong style={{ fontSize: '0.9375rem', color: 'var(--color-text-main)' }}>
                {t('teacher.salary.feature2Title', 'Attendance Sync')}
              </strong>
            </div>
            <p style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', margin: 0 }}>
              {t(
                'teacher.salary.feature2Desc',
                'Automated working-day synchronization directly with school records.'
              )}
            </p>
          </div>

          <div
            style={{
              padding: '16px',
              background: 'var(--color-surface-alt)',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--color-border)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
              <ShieldCheck size={20} style={{ color: '#0284c7' }} />
              <strong style={{ fontSize: '0.9375rem', color: 'var(--color-text-main)' }}>
                {t('teacher.salary.feature3Title', 'Direct Ledger')}
              </strong>
            </div>
            <p style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', margin: 0 }}>
              {t(
                'teacher.salary.feature3Desc',
                'Track bank disbursement records and institutional payment statuses.'
              )}
            </p>
          </div>
        </div>

        {/* Office Contact Note */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.85rem',
            color: 'var(--color-text-muted)',
            padding: '8px 16px',
            borderRadius: 'var(--radius-full)',
            background: 'var(--color-surface-alt)',
            border: '1px solid var(--color-border)',
          }}
        >
          <Building2 size={16} />
          <span>
            {t(
              'teacher.salary.contactNotice',
              'For any immediate compensation queries, please contact the administrative office.'
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
