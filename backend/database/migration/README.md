# JPID Public School — Historical Data Migration Pipeline & Specification (Actual Export)

This document defines the complete technical architecture, data reconciliation, academic session mappings, and quality audit for the legacy school management export (`migration_export.zip`).

---

## 1. System Inventory: Actual Export Datasets

The migration pipeline has been adapted to parse, audit, and reconcile the 11 relational files from the legacy school system:

| File Name | Record Count | Architectural Purpose |
| :--- | :---: | :--- |
| `students_export.csv` | 283 | Permanent student master records, admission numbers, demographics |
| `student_enrollments_export.csv` | 283 | Class, section, and roll number academic trajectory |
| `fee_structures_export.csv` | 17 | Class-level fee structures (NUR through Class 12 Science/Arts) |
| `fee_components_export.csv` | 19 | Itemized monthly fee components, admission fees, and old dues |
| `student_fee_assignments_export.csv` | 283 | Student-to-fee-structure links and monthly fee amounts |
| `fee_payments_export.csv` | 338 | Financial transaction receipts (`RCP-XXXXXX`), modes, and notes |
| `payment_allocations_export.csv` | 551 | Granular ledger distributions (monthly fee, old dues, admission fee) |
| `monthly_fee_status_export.csv` | 897 | Month-by-month fee status (monthly fee, amount paid, amount due) |
| `student_opening_balances_export.csv` | 92 | Exported old-dues collections derived from `fee_payments.old_fee` |
| `migration_id_mapping.csv` | 528 | Relational join mapping linking old student, payment, and allocation IDs |
| `migration_data_quality_report.csv` | 24 | Baseline export metrics and constraint documentation |

---

## 2. Core Architectural Resolutions

### 2.1 Critical Issue 1: Academic Session Mapping (2026-27 Cycle)
- **Session Authority:** The target academic session is **`2026-27`** (April 1, 2026 to March 31, 2027).
- **Billing Cycle:** In standard Indian April → March billing:
  - April 2026 (`month = 4`) through March 2027 (`month = 3`) belong to `2026-27`.
  - 891 out of 897 monthly status records (99.3%) fall within `2026-27`.
  - All 338 payment transactions occurred between July 1, 2026 and September 14, 2026 (100% within `2026-27`).
- **Cross-Session Advance Handling (April, May, June 2027):**
  - Exactly two students (**Rajjab Ali** `RAJJ8954` and **Guljar** `GULJ8954`) paid ₹5,400 each on `2026-07-06` for a full 12-month advance lumpsum.
  - Because their payment was received in July 2026, 9 months belong to `2026-27` ($9 \times 450 = 4050$) and 3 months (April, May, June 2027) belong to `2027-28` ($3 \times 450 = 1350$).
  - In our schema, the payment receipt is registered in `2026-27` (when cash was received). The ₹1,350 future period amount is recorded as `allocation_type = 'advance'`, cleanly following our schema's native advance ledger rules without violating foreign-key constraints.

### 2.2 Critical Issue 2: Old Auth User IDs Isolation
- **Old Credentials Purged:** `students_export.csv` contains legacy `auth_user_id` values for all 283 students.
- **Security Rule:** These legacy Auth IDs belong to an old environment and **MUST NOT** be imported as auth identities into the new Supabase project.
- **Implementation:** During migration, `students.user_id` is set to **`NULL`**. New Supabase Auth accounts will be provisioned on-demand via `AccountService` after migration is fully verified.

### 2.3 Critical Issue 3: Payment Amount & Composite Fee Model
In the legacy export:
- `fee_payments.amount_paid`: Represents monthly fee + old fee collections.
- `fee_payments.admission_fee_amount`: Stored in a separate column (53,935 total across 98 transactions).
- **Mathematical Invariant:**
  $$\text{Real Transaction Value} = \text{amount\_paid} + \text{admission\_fee\_amount}$$
- **Verification Across All 338 Payments:**
  $$\text{Real Transaction Value} = 246,600.00 + 53,935.00 = \mathbf{300,535.00}$$
  $$\sum (\text{Payment Allocations}) = \mathbf{300,535.00} \quad (\text{Zero Discrepancy!})$$
- By setting `fee_payments.amount = amount_paid + admission_fee_amount`, `validate_payment_allocation_amount()` trigger constraints are strictly respected and zero admission fees are lost.

### 2.4 Critical Issue 4: Old Dues & Opening Balances Clarification
- `student_opening_balances_export.csv` contains 92 records with `balance_type = 'old_dues_paid'` totaling ₹123,900.
- **Crucial Finding:** These 92 records represent old dues that were **ALREADY PAID** by students during July–September 2026 (with receipts like `RCP-000096`).
- They are already accounted for as payments in `fee_payments` and allocated in `payment_allocations` with `allocation_type = 'old_dues'`.
- Inserting them into `student_opening_balances` would treat paid money as unpaid debt and double-charge students!
- **Resolution:** `student_opening_balances` remains empty for this migration because the export contains zero unpaid opening liabilities.

### 2.5 Critical Issue 5: Monthly Status Reconciliation
- `monthly_fee_status_export.csv` contains 897 records across 283 students.
- Total amount paid across monthly status records: **₹122,700.00**.
- Total monthly fee allocations in `payment_allocations_export.csv`: **₹122,700.00**.
- **Difference:** **₹0.00 (Exact 100% Match!)**

---

## 3. Financial Reconciliation Summary

Across all 283 students:
- **Total Historical Receipts Received:** ₹300,535.00
  - Monthly Fee Paid: ₹122,700.00
  - Old Dues Paid: ₹123,900.00
  - Admission / Composite Fees Paid: ₹53,935.00
- **Total Monthly Fee Outstanding Due (as of export date):** ₹287,900.00
- **Balanced Students:** 195 (All paid amounts reconcile to ₹0.00 difference)
- **Students with ₹0 Historical Payments:** 88 (Active fee assignments with 100% dues pending)
- **Discrepancies:** **0**

---

## 4. Data Quality & Manual Review Audit

The migration engine automatically generated [`reports/migration-manual-review.csv`](file:///d:/school%20website/backend/database/migration/reports/migration-manual-review.csv) for administrative oversight:

1. **Duplicate Student Names in the Same Class (2 cases):**
   - `Princi Shahu` (Class 1): `PRIN7153` (Roll 22, Phone 8795637153) vs `PRIN715397` (Roll 22, Phone 8795637153).
   - `Shivani` (Class 10): `SHIV359752` (Roll 28, Phone 7524823597) vs `SHIV3597` (Roll 2, Phone 9838852956).
   - *Handling:* Both records preserved as distinct entities because their `student_id` UUIDs and `admission_number`s are distinct.
2. **Non-Numeric Roll Numbers (2 students):**
   - Students `Meena` (`MEEN9175`, Class 1-A) and `Vahid` (`VAHI4722`, Class 1-A) have roll number `'A'`.
   - *Handling:* Converted to `NULL` for `student_enrollments.roll_number` (which requires integer) and flagged for review.
3. **Shared Mobile Numbers (57 groups):**
   - Sibling groups sharing the same parent contact number. Preserved without merging.
4. **Students with ₹0 Payments (88 students):**
   - Documented in review report for fee collection follow-up.
5. **Cross-Session Advance Payments (2 students):**
   - Rajjab Ali and Guljar paid ₹1,350 towards April–June 2027.

---

## 5. CLI Execution Guide

From `backend/`:

### 5.1 Dry-Run (Default Mode — Zero Database Writes)
```bash
npx tsx database/migration/scripts/migrate.ts
```
*Parses all 11 export files, audits quality, reconciles 283 students, and regenerates all 4 reports in `reports/`.*

### 5.2 Actual Database Import (Requires Explicit Flag)
```bash
npx tsx database/migration/scripts/migrate.ts --import
```
*Safely performs idempotent import into Supabase PostgreSQL when approved.*
