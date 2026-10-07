// ============================================
// JPID PUBLIC SCHOOL — Student Account Management
// ============================================
// Admin-only panel for managing student authentication
// accounts: bulk provisioning, individual create/reset/
// disable/reactivate. All student financial data is
// preserved regardless of account state.
// ============================================

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users,
  Search,
  UserPlus,
  KeyRound,
  UserX,
  UserCheck,
  Loader2,
  RefreshCw,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Zap,
} from 'lucide-react';
import { supabase, isFrontendSupabaseConfigured } from '../../../lib/supabase';
import './StudentAccountManagement.css';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// ---- Types ----

type AccountStatus = 'no_account' | 'active' | 'inactive' | 'no_mobile';

interface StudentAccountRow {
  id: string;
  admissionNumber: string;
  fullName: string;
  contactPhone: string | null;
  className: string;
  section: string;
  userId: string | null;
  isActive: boolean | null;
}

interface BulkResult {
  total: number;
  provisioned: number;
  skipped: number;
  failed: Array<{ admissionNumber: string; name: string; reason: string }>;
  noMobile: Array<{ admissionNumber: string; name: string }>;
}

// ---- API helpers ----

async function getAdminHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (isFrontendSupabaseConfigured) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }
    } catch { /* ignore */ }
  }
  return headers;
}

async function apiPost(path: string): Promise<{ success: boolean; data?: any; message?: string }> {
  const headers = await getAdminHeaders();
  const res = await fetch(`${API_BASE_URL}${path}`, { method: 'POST', headers });
  return res.json();
}

// ---- Component ----

const PAGE_SIZE = 20;

export function StudentAccountManagement() {
  const [students, setStudents] = useState<StudentAccountRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'no_account' | 'active' | 'inactive' | 'no_mobile'>('all');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkResult | null>(null);

  const [actionMsg, setActionMsg] = useState<{ id: string; msg: string; ok: boolean } | null>(null);
  const msgTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ---- Stats (derived from Supabase, updated each load) ----
  const [stats, setStats] = useState({ total: 0, provisioned: 0, pending: 0, inactive: 0, noMobile: 0 });

  // ---- Fetch students ----
  const fetchStudents = useCallback(async () => {
    setLoading(true);
    try {
      const offset = (page - 1) * PAGE_SIZE;

      let query = supabase
        .from('students')
        .select(
          `id, admission_number, full_name, contact_phone, is_active, user_id,
           student_enrollments!inner(
             classes!inner(class_name),
             sections!inner(section_name)
           )`,
          { count: 'exact' }
        )
        .range(offset, offset + PAGE_SIZE - 1)
        .order('full_name');

      if (search.trim()) {
        query = query.or(
          `full_name.ilike.%${search.trim()}%,admission_number.ilike.%${search.trim()}%`
        );
      }

      if (statusFilter === 'no_account') {
        query = query.is('user_id', null).not('contact_phone', 'is', null);
      } else if (statusFilter === 'active') {
        query = query.not('user_id', 'is', null).eq('is_active', true);
      } else if (statusFilter === 'inactive') {
        query = query.not('user_id', 'is', null).eq('is_active', false);
      } else if (statusFilter === 'no_mobile') {
        query = query.is('contact_phone', null);
      }

      const { data, count, error } = await query;

      if (error) throw error;

      const rows: StudentAccountRow[] = (data || []).map((s: any) => {
        const enrollment = Array.isArray(s.student_enrollments) ? s.student_enrollments[0] : s.student_enrollments;
        return {
          id: s.id,
          admissionNumber: String(s.admission_number),
          fullName: s.full_name,
          contactPhone: s.contact_phone || null,
          className: enrollment?.classes?.class_name ?? '—',
          section: enrollment?.sections?.section_name ?? '—',
          userId: s.user_id || null,
          isActive: s.is_active,
        };
      });

      setStudents(rows);
      setTotalCount(count || 0);

      // Fetch overall stats
      const [all, prov, inact, noMob] = await Promise.all([
        supabase.from('students').select('id', { count: 'exact', head: true }),
        supabase.from('students').select('id', { count: 'exact', head: true }).not('user_id', 'is', null),
        supabase.from('students').select('id', { count: 'exact', head: true }).not('user_id', 'is', null).eq('is_active', false),
        supabase.from('students').select('id', { count: 'exact', head: true }).is('contact_phone', null),
      ]);

      const total = all.count || 0;
      const provisioned = prov.count || 0;
      const inactive = inact.count || 0;
      const noMobile = noMob.count || 0;
      setStats({ total, provisioned, pending: total - provisioned - noMobile, inactive, noMobile });
    } catch (err) {
      console.error('StudentAccountManagement: fetch error', err);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  // ---- Account status helper ----
  function getStatus(row: StudentAccountRow): AccountStatus {
    if (!row.contactPhone) return 'no_mobile';
    if (!row.userId) return 'no_account';
    if (row.isActive === false) return 'inactive';
    return 'active';
  }

  // ---- Actions ----
  function showMsg(id: string, msg: string, ok: boolean) {
    if (msgTimer.current) clearTimeout(msgTimer.current);
    setActionMsg({ id, msg, ok });
    msgTimer.current = setTimeout(() => setActionMsg(null), 4000);
  }

  async function handleCreate(row: StudentAccountRow) {
    setBusyId(row.id);
    try {
      const result = await apiPost(`/admin/students/${row.id}/account`);
      if (result.success) {
        showMsg(row.id, 'Account created. Initial password = mobile number.', true);
        fetchStudents();
      } else {
        showMsg(row.id, result.message || 'Failed to create account.', false);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleReset(row: StudentAccountRow) {
    setBusyId(row.id);
    try {
      const result = await apiPost(`/admin/students/${row.id}/reset-password`);
      if (result.success) {
        showMsg(row.id, 'Password reset to mobile number. Student must change on next login.', true);
      } else {
        showMsg(row.id, result.message || 'Reset failed.', false);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleDisable(row: StudentAccountRow) {
    if (!row.userId) return;
    setBusyId(row.id);
    try {
      const result = await apiPost(`/admin/users/${row.userId}/deactivate`);
      if (result.success) {
        showMsg(row.id, 'Account disabled. Financial data preserved.', true);
        fetchStudents();
      } else {
        showMsg(row.id, result.message || 'Failed to disable.', false);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleEnable(row: StudentAccountRow) {
    if (!row.userId) return;
    setBusyId(row.id);
    try {
      const result = await apiPost(`/admin/users/${row.userId}/reactivate`);
      if (result.success) {
        showMsg(row.id, 'Account reactivated.', true);
        fetchStudents();
      } else {
        showMsg(row.id, result.message || 'Failed to reactivate.', false);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkProvision() {
    setBulkRunning(true);
    setBulkResult(null);
    try {
      const result = await apiPost('/admin/students/bulk-provision');
      if (result.success && result.data) {
        setBulkResult(result.data as BulkResult);
        fetchStudents();
      } else {
        setBulkResult(null);
        alert(result.message || 'Bulk provisioning failed.');
      }
    } finally {
      setBulkRunning(false);
    }
  }

  // ---- Pagination ----
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  // ---- Search debounce ----
  const [rawSearch, setRawSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(rawSearch);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [rawSearch]);

  // ---- Status badge ----
  function StatusBadge({ status }: { status: AccountStatus }) {
    if (status === 'active')    return <span className="sam-status sam-status--active">✓ Active</span>;
    if (status === 'inactive')  return <span className="sam-status sam-status--inactive">✕ Inactive</span>;
    if (status === 'no_mobile') return <span className="sam-status sam-status--none">No Mobile</span>;
    return <span className="sam-status sam-status--pending">No Account</span>;
  }

  return (
    <div>
      {/* Header */}
      <div className="sam-header">
        <h2 className="sam-header__title">
          <Users size={20} />
          Student Account Management
        </h2>
        <p className="sam-header__subtitle">
          Provision, reset, and manage student authentication accounts. Financial records are never affected.
        </p>
      </div>

      {/* Stats */}
      <div className="sam-stats">
        <div className="sam-stat">
          <div className="sam-stat__label">Total Students</div>
          <div className="sam-stat__value">{stats.total}</div>
        </div>
        <div className="sam-stat sam-stat--provisioned">
          <div className="sam-stat__label">Accounts Active</div>
          <div className="sam-stat__value">{stats.provisioned - stats.inactive}</div>
        </div>
        <div className="sam-stat sam-stat--pending">
          <div className="sam-stat__label">No Account Yet</div>
          <div className="sam-stat__value">{stats.pending}</div>
        </div>
        <div className="sam-stat sam-stat--inactive">
          <div className="sam-stat__label">Disabled</div>
          <div className="sam-stat__value">{stats.inactive}</div>
        </div>
        <div className="sam-stat sam-stat--no-mobile">
          <div className="sam-stat__label">No Mobile (Skipped)</div>
          <div className="sam-stat__value">{stats.noMobile}</div>
        </div>
      </div>

      {/* Bulk Provision */}
      <div className="sam-bulk-bar">
        <div className="sam-bulk-bar__text">
          <div className="sam-bulk-bar__title">Provision All Accounts at Once</div>
          <div className="sam-bulk-bar__desc">
            Creates Auth accounts for all students with a registered mobile number.
            Initial password = mobile number. Students will be required to change on first login.
          </div>
        </div>
        <button
          type="button"
          className="sam-bulk-btn"
          id="btn-bulk-provision"
          onClick={handleBulkProvision}
          disabled={bulkRunning}
        >
          {bulkRunning
            ? <><Loader2 size={16} style={{ animation: 'sam-spin 0.8s linear infinite' }} /> Provisioning...</>
            : <><Zap size={16} /> Provision All Accounts</>
          }
        </button>

        {bulkResult && (
          <div className="sam-bulk-result">
            <span className="sam-bulk-result__ok">✓ Provisioned: {bulkResult.provisioned}</span>
            {' · '}
            <span>Skipped (already had account): {bulkResult.skipped - bulkResult.noMobile.length}</span>
            {' · '}
            {bulkResult.noMobile.length > 0 && (
              <span className="sam-bulk-result__warn">No Mobile (Skipped): {bulkResult.noMobile.length}</span>
            )}
            {' · '}
            {bulkResult.failed.length > 0 && (
              <span className="sam-bulk-result__err">Failed: {bulkResult.failed.length}</span>
            )}
            {' · '}
            <span>Total: {bulkResult.total}</span>
          </div>
        )}

        {/* No-mobile list from bulk */}
        {bulkResult && bulkResult.noMobile.length > 0 && (
          <div className="sam-no-mobile">
            <div className="sam-no-mobile__title">
              <AlertTriangle size={14} />
              Students skipped — no registered mobile number ({bulkResult.noMobile.length}):
            </div>
            <ul>
              {bulkResult.noMobile.map((s) => (
                <li key={s.admissionNumber}><strong>{s.admissionNumber}</strong> — {s.name}</li>
              ))}
            </ul>
            <div style={{ marginTop: '0.5rem', fontSize: '0.78rem' }}>
              Please assign a mobile number in the student record before creating their account.
            </div>
          </div>
        )}
      </div>

      {/* Toolbar */}
      <div className="sam-toolbar">
        <div className="sam-search-wrap">
          <Search size={15} className="sam-search-icon" />
          <input
            type="text"
            className="sam-search"
            id="sam-search-input"
            placeholder="Search by name or admission number..."
            value={rawSearch}
            onChange={(e) => setRawSearch(e.target.value)}
          />
        </div>
        <select
          className="sam-filter"
          id="sam-status-filter"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value as typeof statusFilter); setPage(1); }}
        >
          <option value="all">All Students</option>
          <option value="active">Active Accounts</option>
          <option value="no_account">No Account</option>
          <option value="inactive">Disabled</option>
          <option value="no_mobile">No Mobile</option>
        </select>
        <button
          type="button"
          className="sam-btn sam-btn--reset"
          onClick={fetchStudents}
          disabled={loading}
        >
          <RefreshCw size={13} />
          Refresh
        </button>
      </div>

      {/* Table */}
      <div className="sam-table-wrap">
        {loading ? (
          <div className="sam-loading">
            <div className="sam-spinner" />
            <div>Loading student directory...</div>
          </div>
        ) : students.length === 0 ? (
          <div className="sam-empty">No students match the current filter.</div>
        ) : (
          <table className="sam-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Class</th>
                <th>Mobile</th>
                <th>Account Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {students.map((row) => {
                const status = getStatus(row);
                const isBusy = busyId === row.id;
                const msg = actionMsg?.id === row.id ? actionMsg : null;

                return (
                  <tr key={row.id}>
                    <td>
                      <div className="sam-student-name">{row.fullName}</div>
                      <div className="sam-student-adm">{row.admissionNumber}</div>
                    </td>
                    <td>{row.className}-{row.section}</td>
                    <td>{row.contactPhone || <span style={{ color: 'var(--color-text-secondary)', fontStyle: 'italic' }}>—</span>}</td>
                    <td>
                      <StatusBadge status={status} />
                      {msg && (
                        <div
                          style={{
                            fontSize: '0.72rem',
                            marginTop: '0.3rem',
                            color: msg.ok ? 'hsl(142,60%,38%)' : 'hsl(0,65%,50%)',
                            lineHeight: 1.4,
                            maxWidth: '200px',
                          }}
                        >
                          {msg.msg}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="sam-actions">
                        {status === 'no_account' && (
                          <button
                            type="button"
                            className="sam-btn sam-btn--create"
                            id={`btn-create-${row.id}`}
                            onClick={() => handleCreate(row)}
                            disabled={isBusy}
                          >
                            {isBusy ? <Loader2 size={12} /> : <UserPlus size={12} />}
                            Create
                          </button>
                        )}

                        {(status === 'active' || status === 'inactive') && (
                          <button
                            type="button"
                            className="sam-btn sam-btn--reset"
                            id={`btn-reset-${row.id}`}
                            onClick={() => handleReset(row)}
                            disabled={isBusy}
                          >
                            {isBusy ? <Loader2 size={12} /> : <KeyRound size={12} />}
                            Reset PWD
                          </button>
                        )}

                        {status === 'active' && (
                          <button
                            type="button"
                            className="sam-btn sam-btn--disable"
                            id={`btn-disable-${row.id}`}
                            onClick={() => handleDisable(row)}
                            disabled={isBusy}
                          >
                            {isBusy ? <Loader2 size={12} /> : <UserX size={12} />}
                            Disable
                          </button>
                        )}

                        {status === 'inactive' && (
                          <button
                            type="button"
                            className="sam-btn sam-btn--enable"
                            id={`btn-enable-${row.id}`}
                            onClick={() => handleEnable(row)}
                            disabled={isBusy}
                          >
                            {isBusy ? <Loader2 size={12} /> : <UserCheck size={12} />}
                            Reactivate
                          </button>
                        )}

                        {status === 'no_mobile' && (
                          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', fontStyle: 'italic' }}>
                            Assign mobile first
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Pagination */}
        {!loading && totalCount > PAGE_SIZE && (
          <div className="sam-pagination">
            <span>
              Showing {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, totalCount)} of {totalCount}
            </span>
            <div className="sam-page-btns">
              <button
                type="button"
                className="sam-page-btn"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                <ChevronLeft size={14} />
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const pageNum = Math.max(1, Math.min(page - 2, totalPages - 4)) + i;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    className={`sam-page-btn ${page === pageNum ? 'sam-page-btn--active' : ''}`}
                    onClick={() => setPage(pageNum)}
                  >
                    {pageNum}
                  </button>
                );
              })}
              <button
                type="button"
                className="sam-page-btn"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
