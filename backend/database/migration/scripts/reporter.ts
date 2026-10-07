// ============================================
// JPID PUBLIC SCHOOL — Migration Reporter (Actual Export)
// ============================================

import fs from 'node:fs';
import type {
  MigrationSummaryReport,
  StudentReconciliationAudit,
  DataQualityIssue,
  ManualReviewRecord,
} from './types.js';

export class MigrationReporter {
  private static escapeCSV(val: any): string {
    if (val === undefined || val === null) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  /**
   * Generates migration-summary.json
   */
  static writeSummaryJSON(report: MigrationSummaryReport, outputPath: string): void {
    fs.writeFileSync(outputPath, JSON.stringify(report, null, 2), 'utf-8');
  }

  /**
   * Generates migration-reconciliation.csv
   */
  static writeReconciliationCSV(
    reconciliations: StudentReconciliationAudit[],
    outputPath: string
  ): void {
    const lines = [
      'Admission Number,Student Name,Class,Section,Monthly Expected,Monthly Paid,Old Dues Paid,Admission Paid,Total Historical Payments,Current Outstanding Due,Advance Credit,Source Reported Paid,Source Reported Due,Difference Paid,Status,Notes',
    ];

    for (const r of reconciliations) {
      lines.push(
        [
          r.admissionNumber,
          this.escapeCSV(r.studentName),
          r.className,
          r.sectionName,
          r.monthlyFeeExpected.toFixed(2),
          r.monthlyAmountPaid.toFixed(2),
          r.oldDuesPaid.toFixed(2),
          r.admissionFeesPaid.toFixed(2),
          r.totalHistoricalPayments.toFixed(2),
          r.currentOutstandingDue.toFixed(2),
          r.advanceCredit.toFixed(2),
          r.sourceReportedTotalPaid.toFixed(2),
          r.sourceReportedTotalDue.toFixed(2),
          r.differencePaid.toFixed(2),
          r.reconciliationStatus,
          this.escapeCSV(r.notes),
        ].join(',')
      );
    }

    fs.writeFileSync(outputPath, lines.join('\n'), 'utf-8');
  }

  /**
   * Generates migration-data-quality.csv
   */
  static writeDataQualityCSV(issues: DataQualityIssue[], outputPath: string): void {
    const lines = ['Category,Severity,Identifier,Details,Action Taken or Required'];

    for (const i of issues) {
      lines.push(
        [
          i.category,
          i.severity,
          this.escapeCSV(i.identifier),
          this.escapeCSV(i.details),
          this.escapeCSV(i.actionTakenOrRequired),
        ].join(',')
      );
    }

    fs.writeFileSync(outputPath, lines.join('\n'), 'utf-8');
  }

  /**
   * Generates migration-errors.csv
   */
  static writeErrorsCSV(issues: DataQualityIssue[], outputPath: string): void {
    const lines = ['Category,Severity,Identifier,Details,Action Taken or Required'];

    for (const i of issues) {
      lines.push(
        [
          i.category,
          i.severity,
          this.escapeCSV(i.identifier),
          this.escapeCSV(i.details),
          this.escapeCSV(i.actionTakenOrRequired),
        ].join(',')
      );
    }

    fs.writeFileSync(outputPath, lines.join('\n'), 'utf-8');
  }

  /**
   * Generates migration-manual-review.csv
   */
  static writeManualReviewCSV(records: ManualReviewRecord[], outputPath: string): void {
    const lines = ['Issue Type,Admission Number,Student Name,Class,Description,Suggested Action'];

    for (const r of records) {
      lines.push(
        [
          r.issueType,
          r.admissionNumber,
          this.escapeCSV(r.studentName),
          r.className,
          this.escapeCSV(r.description),
          this.escapeCSV(r.suggestedAction),
        ].join(',')
      );
    }

    fs.writeFileSync(outputPath, lines.join('\n'), 'utf-8');
  }
}
