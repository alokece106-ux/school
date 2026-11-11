// ============================================
// JPID PUBLIC SCHOOL — Student Account Management
// ============================================
// Admin-only panel for managing student authentication
// accounts: add/edit students, bulk provisioning, individual create/reset/
// disable/reactivate. All student financial data is
// preserved regardless of account state.
// ============================================

import { useState, useEffect, useCallback, useRef, useContext } from 'react';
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
  Edit2,
  X,
  Check,
  Sparkles,
  BookOpen,
  User,
  Phone,
  MapPin,
} from 'lucide-react';
import { AuthContext } from '../../../contexts/AuthProvider';
import { authenticatedFetch } from '../../../services/auth/authService';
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
  address: string | null;
}

interface BulkResult {
  total: number;
  provisioned: number;
  skipped: number;
  failed: Array<{ admissionNumber: string; name: string; reason: string }>;
  noMobile: Array<{ admissionNumber: string; name: string }>;
}

interface MasterClass {
  id: string;
  name: string;
}

interface MasterSection {
  id: string;
  name: string;
  class_id: string;
}

interface MasterAcademicData {
  currentSession: { id: string; name: string } | null;
  classes: MasterClass[];
  sections: MasterSection[];
}

interface StudentFormData {
  fullName: string;
  dateOfBirth: string;
  gender: 'Male' | 'Female' | 'Other';
  religion: string;
  caste: string;
  classId: string;
  sectionId: string;
  rollNumber: string;
  admissionNumber: string;
  fatherGuardianName: string;
  contactPhone: string;
  address: string;
}

// ---- Admission Number Live Preview Helper ----
function computeAdmissionNumberPreview(fullName: string, mobile: string): string {
  const letters = (fullName || '').replace(/[^a-zA-Z]/g, '').toUpperCase();
  let prefix = letters.slice(0, 4);
  if (prefix.length < 4) {
    prefix = prefix.padEnd(4, 'X');
  }
  const digits = (mobile || '').replace(/\D/g, '');
  const suffix = digits.length >= 4 ? digits.slice(-4) : '••••';
  return `${prefix}${suffix}`;
}

// ---- API helpers ----

async function apiGet(path: string): Promise<{ success: boolean; data?: any; pagination?: any; stats?: any; message?: string }> {
  const res = await authenticatedFetch(`${API_BASE_URL}${path}`, { method: 'GET' });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error('Your session has expired or is invalid. Please log in again.');
    }
    throw new Error(json.message || `Server returned error (${res.status})`);
  }
  return json;
}

async function apiPost(path: string, body?: any): Promise<{ success: boolean; data?: any; message?: string }> {
  const res = await authenticatedFetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      json.message = 'Your session has expired or is invalid. Please log in again.';
    } else if (!json.message) {
      json.message = `Server returned error (${res.status})`;
    }
  }
  return json;
}

async function apiPut(path: string, body?: any): Promise<{ success: boolean; data?: any; message?: string }> {
  const res = await authenticatedFetch(`${API_BASE_URL}${path}`, {
    method: 'PUT',
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      json.message = 'Your session has expired or is invalid. Please log in again.';
    } else if (!json.message) {
      json.message = `Server returned error (${res.status})`;
    }
  }
  return json;
}

// ---- Component ----

const PAGE_SIZE = 20;

export function StudentAccountManagement() {
  const { openLoginModal } = useContext(AuthContext);
  const [students, setStudents] = useState<StudentAccountRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'no_account' | 'active' | 'inactive' | 'no_mobile'>('all');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkResult | null>(null);

  const [actionMsg, setActionMsg] = useState<{ id: string; msg: string; ok: boolean } | null>(null);
  const msgTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ---- Stats (authoritative from backend, updated each load) ----
  const [stats, setStats] = useState({ total: 0, provisioned: 0, pending: 0, inactive: 0, noMobile: 0 });

  // ---- Master Academic Data for Add/Edit Modal ----
  const [masterData, setMasterData] = useState<MasterAcademicData | null>(null);
  const [masterLoading, setMasterLoading] = useState(false);

  // ---- Add / Edit Student Modal State ----
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [originalDateOfBirth, setOriginalDateOfBirth] = useState<string>('');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const initialFormData: StudentFormData = {
    fullName: '',
    dateOfBirth: '',
    gender: 'Male',
    religion: 'Hindu',
    caste: '',
    classId: '',
    sectionId: '',
    rollNumber: '',
    admissionNumber: '',
    fatherGuardianName: '',
    contactPhone: '',
    address: '',
  };

  const [formData, setFormData] = useState<StudentFormData>(initialFormData);

  // ---- Load Master Data (Classes, Sections, Sessions) ----
  const fetchMasterData = useCallback(async () => {
    try {
      setMasterLoading(true);
      const res = await apiGet('/admin/students/academic-master');
      if (res.success && res.data) {
        setMasterData(res.data);
        return res.data as MasterAcademicData;
      }
    } catch (err) {
      console.error('Failed to load academic master data:', err);
    } finally {
      setMasterLoading(false);
    }
    return null;
  }, []);

  // ---- Fetch students via Backend API ----
  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });

      if (search.trim()) {
        params.set('search', search.trim());
      }

      if (statusFilter !== 'all') {
        params.set('accountStatus', statusFilter);
      }

      const result = await apiGet(`/admin/students?${params.toString()}`);

      if (!result.success) {
        throw new Error(result.message || 'Failed to list students.');
      }

      const rows: StudentAccountRow[] = (result.data || []).map((s: any) => {
        const enrollments = Array.isArray(s.student_enrollments) ? s.student_enrollments : [];
        const currentEnrollment =
          enrollments.find((e: any) => e.academic_sessions?.is_current) ||
          enrollments[0] ||
          null;

        return {
          id: s.id,
          admissionNumber: String(s.admission_number || s.admission_id || ''),
          fullName: s.full_name,
          contactPhone: s.contact_phone || null,
          className: currentEnrollment?.classes?.name ?? '—',
          section: currentEnrollment?.sections?.name ?? '—',
          userId: s.user_id || null,
          isActive: s.is_active,
          address: s.address && String(s.address).trim() ? String(s.address).trim() : null,
        };
      });

      setStudents(rows);
      setTotalCount(result.pagination?.total || 0);

      if (result.stats) {
        setStats({
          total: result.stats.total || 0,
          provisioned: result.stats.provisioned || 0,
          pending: result.stats.pending || 0,
          inactive: result.stats.inactive || 0,
          noMobile: result.stats.noMobile || 0,
        });
      }
    } catch (err: any) {
      console.error('StudentAccountManagement: fetch error', err);
      setFetchError(err?.message || 'Failed to connect to the student account service. Please check your network and retry.');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  // ---- Open Add Student Modal ----
  const handleOpenAddModal = async () => {
    let currentMaster = masterData;
    if (!currentMaster) {
      currentMaster = await fetchMasterData();
    }

    const defaultClassId = currentMaster?.classes[0]?.id || '';
    const filteredSections = currentMaster?.sections.filter((s) => s.class_id === defaultClassId) || [];
    const defaultSectionId = filteredSections[0]?.id || '';

    setModalMode('add');
    setEditingStudentId(null);
    setFormError(null);
    setFormSuccess(null);
    setFormData({
      ...initialFormData,
      classId: defaultClassId,
      sectionId: defaultSectionId,
      admissionNumber: computeAdmissionNumberPreview('', ''),
    });
    setIsModalOpen(true);
  };

  // ---- Open Edit Student Modal ----
  const handleOpenEditModal = async (studentRow: StudentAccountRow) => {
    setBusyId(studentRow.id);
    setFormError(null);
    setFormSuccess(null);
    try {
      let currentMaster = masterData;
      if (!currentMaster) {
        currentMaster = await fetchMasterData();
      }

      const res = await apiGet(`/admin/students/${studentRow.id}`);
      if (!res.success || !res.data) {
        throw new Error(res.message || 'Failed to fetch student details.');
      }

      const s = res.data;
      const enrollments = Array.isArray(s.student_enrollments) ? s.student_enrollments : [];
      const currentEnrollment =
        enrollments.find((e: any) => e.academic_sessions?.is_current) ||
        enrollments[0] ||
        null;

      const currentClassId = currentEnrollment?.classes?.id || '';
      const currentSectionId = currentEnrollment?.sections?.id || '';

      const existingDob = s.date_of_birth ? s.date_of_birth.split('T')[0] : '';
      setModalMode('edit');
      setEditingStudentId(s.id);
      setOriginalDateOfBirth(existingDob);
      setFormData({
        fullName: s.full_name || '',
        dateOfBirth: existingDob,
        gender: (s.gender as any) || 'Male',
        religion: s.religion || '',
        caste: s.caste || '',
        classId: currentClassId || currentMaster?.classes[0]?.id || '',
        sectionId: currentSectionId || '',
        rollNumber: currentEnrollment?.roll_number !== undefined && currentEnrollment?.roll_number !== null
          ? String(currentEnrollment.roll_number)
          : '',
        admissionNumber: String(s.admission_number || s.admission_id || ''),
        fatherGuardianName: s.father_guardian_name || '',
        contactPhone: s.contact_phone || '',
        address: s.address || '',
      });

      setIsModalOpen(true);
    } catch (err: any) {
      alert(err.message || 'Unable to open student edit form.');
    } finally {
      setBusyId(null);
    }
  };

  // ---- Handle Class Change (Filters Sections dynamically) ----
  const handleClassChange = (newClassId: string) => {
    const availableSections = masterData?.sections.filter((s) => s.class_id === newClassId) || [];
    setFormData((prev) => ({
      ...prev,
      classId: newClassId,
      sectionId: availableSections[0]?.id || '',
    }));
  };

  // ---- Form Submission (Add or Edit) ----
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    // Validation checks
    if (!formData.fullName.trim()) {
      setFormError('Student Full Name is required.');
      return;
    }
    const dobTrimmed = formData.dateOfBirth.trim();
    if (dobTrimmed) {
      const todayIST = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().split('T')[0];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dobTrimmed) || dobTrimmed > todayIST) {
        setFormError('Please enter a valid Date of Birth (not in the future).');
        return;
      }
    }
    if (!formData.gender) {
      setFormError('Gender is required.');
      return;
    }
    if (modalMode === 'add' && !formData.religion.trim()) {
      setFormError('Religion is required.');
      return;
    }
    if (!formData.classId) {
      setFormError('Class selection is required.');
      return;
    }
    if (!formData.sectionId) {
      setFormError('Section selection is required.');
      return;
    }
    let parsedRoll: number | undefined;
    if (formData.rollNumber.trim() !== '') {
      parsedRoll = parseInt(formData.rollNumber, 10);
      if (isNaN(parsedRoll) || parsedRoll <= 0) {
        setFormError('A valid positive roll number is required.');
        return;
      }
    } else if (modalMode === 'add') {
      setFormError('A valid positive roll number is required.');
      return;
    }
    if (!formData.fatherGuardianName.trim()) {
      setFormError("Guardian's Name is required.");
      return;
    }
    const cleanPhone = formData.contactPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setFormError('A valid 10-digit mobile number is required.');
      return;
    }
    if (!formData.address.trim()) {
      setFormError('Full residential address is required.');
      return;
    }

    try {
      setFormSubmitting(true);

      if (modalMode === 'add') {
        const payload = {
          fullName: formData.fullName.trim(),
          dateOfBirth: dobTrimmed || null,
          gender: formData.gender,
          religion: formData.religion.trim(),
          caste: formData.caste.trim() || undefined,
          classId: formData.classId,
          sectionId: formData.sectionId,
          rollNumber: parsedRoll!,
          fatherGuardianName: formData.fatherGuardianName.trim(),
          contactPhone: cleanPhone,
          address: formData.address.trim(),
        };

        const result = await apiPost('/admin/students', payload);
        if (!result.success) {
          throw new Error(result.message || 'Failed to create student.');
        }

        setFormSuccess(`Student created successfully! Login ID: ${result.data?.admissionNumber}`);
        setTimeout(() => {
          setIsModalOpen(false);
          fetchStudents();
        }, 1200);
      } else if (modalMode === 'edit' && editingStudentId) {
        const payload: Record<string, any> = {
          fullName: formData.fullName.trim(),
          gender: formData.gender,
          religion: formData.religion.trim() || undefined,
          caste: formData.caste.trim() || undefined,
          classId: formData.classId,
          sectionId: formData.sectionId,
          rollNumber: parsedRoll,
          fatherGuardianName: formData.fatherGuardianName.trim(),
          contactPhone: cleanPhone,
          address: formData.address.trim(),
        };
        if (dobTrimmed !== originalDateOfBirth) {
          payload.dateOfBirth = dobTrimmed || null;
        }

        const result = await apiPut(`/admin/students/${editingStudentId}`, payload);
        if (!result.success) {
          throw new Error(result.message || 'Failed to update student.');
        }

        setFormSuccess('Student record updated successfully.');
        setTimeout(() => {
          setIsModalOpen(false);
          fetchStudents();
        }, 1000);
      }
    } catch (err: any) {
      console.error('Student form submission error:', err);
      setFormError(err.message || 'An error occurred during submission.');
    } finally {
      setFormSubmitting(false);
    }
  };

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
    if (status === 'active') return <span className="sam-status sam-status--active">✓ Active</span>;
    if (status === 'inactive') return <span className="sam-status sam-status--inactive">✕ Inactive</span>;
    if (status === 'no_mobile') return <span className="sam-status sam-status--none">No Mobile</span>;
    return <span className="sam-status sam-status--pending">No Account</span>;
  }

  // Filter sections for currently selected class in modal
  const modalSections = masterData?.sections.filter((s) => s.class_id === formData.classId) || [];

  return (
    <div>
      {/* Header */}
      <div className="sam-header">
        <h2 className="sam-header__title">
          <Users size={20} />
          Student Account Management
        </h2>
        <p className="sam-header__subtitle">
          Provision, reset, add, edit, and manage student authentication accounts. Financial records are never affected.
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
        <button
          type="button"
          className="sam-btn sam-btn--add-student"
          id="btn-add-student"
          onClick={handleOpenAddModal}
        >
          <UserPlus size={15} />
          + Add Student
        </button>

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
        ) : fetchError ? (
          <div className="sam-error-box">
            <AlertTriangle size={24} className="sam-error-box__icon" />
            <div className="sam-error-box__text">
              <strong>Unable to Load Students</strong>
              <p>{fetchError}</p>
            </div>
            {fetchError.toLowerCase().includes('session') ||
            fetchError.toLowerCase().includes('log in') ||
            fetchError.toLowerCase().includes('unauthorized') ||
            fetchError.toLowerCase().includes('expired') ||
            fetchError.toLowerCase().includes('revoked') ? (
              <button
                type="button"
                className="sam-btn sam-btn--primary"
                onClick={() => openLoginModal('/admin/students')}
              >
                <KeyRound size={13} />
                Log In Again
              </button>
            ) : (
              <button
                type="button"
                className="sam-btn sam-btn--reset"
                onClick={fetchStudents}
              >
                <RefreshCw size={13} />
                Retry
              </button>
            )}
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
                <th>Address</th>
                <th>Actions</th>
                <th>Account Status</th>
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
                    <td className="sam-address-cell">
                      {row.address ? (
                        <span className="sam-address-text" title={row.address}>
                          {row.address}
                        </span>
                      ) : (
                        <span className="sam-address-empty">Not added</span>
                      )}
                    </td>
                    <td>
                      <div className="sam-actions">
                        {/* Edit Student Button */}
                        <button
                          type="button"
                          className="sam-btn sam-btn--edit"
                          id={`btn-edit-${row.id}`}
                          onClick={() => handleOpenEditModal(row)}
                          disabled={isBusy}
                          title="Edit Student Information"
                        >
                          <Edit2 size={12} />
                          Edit
                        </button>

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

      {/* ======================================================== */}
      {/* Modal: Add Student & Edit Student */}
      {/* ======================================================== */}
      {isModalOpen && (
        <div className="sam-modal-overlay">
          <div className="sam-modal">
            {/* Header */}
            <div className="sam-modal__header">
              <div>
                <h3 className="sam-modal__title">
                  {modalMode === 'add' ? (
                    <>
                      <UserPlus size={18} /> Add New Student
                    </>
                  ) : (
                    <>
                      <Edit2 size={18} /> Edit Student Record
                    </>
                  )}
                </h3>
                <p className="sam-modal__subtitle">
                  {modalMode === 'add'
                    ? 'Enter student personal, academic, guardian, and residential details to provision record and portal login.'
                    : 'Modify student information. Permanent admission number and credentials remain safe.'}
                </p>
              </div>
              <button
                type="button"
                className="sam-modal__close"
                onClick={() => !formSubmitting && setIsModalOpen(false)}
                disabled={formSubmitting}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleFormSubmit} className="sam-modal__form">
              {formError && (
                <div className="sam-form-alert sam-form-alert--error">
                  <AlertTriangle size={16} />
                  <span>{formError}</span>
                </div>
              )}

              {formSuccess && (
                <div className="sam-form-alert sam-form-alert--success">
                  <Check size={16} />
                  <span>{formSuccess}</span>
                </div>
              )}

              {masterLoading && (
                <div style={{ textAlign: 'center', padding: '1rem', color: 'var(--color-text-secondary)' }}>
                  <Loader2 size={16} style={{ animation: 'sam-spin 0.8s linear infinite', display: 'inline', marginRight: '6px' }} />
                  Loading academic classes & sections...
                </div>
              )}

              {/* SECTION 1: Personal Information */}
              <div className="sam-form-section">
                <div className="sam-form-section__header">
                  <User size={15} />
                  <span>Personal Information</span>
                </div>

                <div className="sam-form-row">
                  <div className="sam-form-group sam-form-group--full">
                    <label htmlFor="student-full-name">
                      Full Name <span className="sam-req">*</span>
                    </label>
                    <input
                      id="student-full-name"
                      type="text"
                      required
                      placeholder="e.g. Mohammad Ali"
                      value={formData.fullName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData((prev) => ({
                          ...prev,
                          fullName: val,
                          admissionNumber:
                            modalMode === 'add'
                              ? computeAdmissionNumberPreview(val, prev.contactPhone)
                              : prev.admissionNumber,
                        }));
                      }}
                    />
                  </div>
                </div>

                <div className="sam-form-row sam-form-row--3col">
                  <div className="sam-form-group">
                    <label htmlFor="student-dob">
                      Date of Birth <span className="sam-opt">(Optional)</span>
                    </label>
                    <input
                      id="student-dob"
                      type="date"
                      max={new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().split('T')[0]}
                      placeholder="Not provided"
                      value={formData.dateOfBirth}
                      onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                    />
                    {!formData.dateOfBirth && (
                      <span className="sam-field-hint">
                        Not provided — leave empty if unavailable.
                      </span>
                    )}
                  </div>

                  <div className="sam-form-group">
                    <label htmlFor="student-gender">
                      Gender <span className="sam-req">*</span>
                    </label>
                    <select
                      id="student-gender"
                      required
                      value={formData.gender}
                      onChange={(e) => setFormData({ ...formData, gender: e.target.value as any })}
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="sam-form-group">
                    <label htmlFor="student-religion">
                      Religion{' '}
                      {modalMode === 'add' ? (
                        <span className="sam-req">*</span>
                      ) : (
                        <span className="sam-opt">(Optional)</span>
                      )}
                    </label>
                    <input
                      id="student-religion"
                      type="text"
                      required={modalMode === 'add'}
                      placeholder={
                        modalMode === 'edit' && !formData.religion
                          ? 'Not provided'
                          : 'e.g. Hindu / Muslim / Sikh'
                      }
                      value={formData.religion}
                      onChange={(e) => setFormData({ ...formData, religion: e.target.value })}
                    />
                  </div>
                </div>

                <div className="sam-form-row">
                  <div className="sam-form-group sam-form-group--full">
                    <label htmlFor="student-caste">
                      Caste / Social Category <span className="sam-opt">(Optional)</span>
                    </label>
                    <input
                      id="student-caste"
                      type="text"
                      placeholder="e.g. General / OBC / SC / ST"
                      value={formData.caste}
                      onChange={(e) => setFormData({ ...formData, caste: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 2: Academic Information */}
              <div className="sam-form-section">
                <div className="sam-form-section__header">
                  <BookOpen size={15} />
                  <span>Academic Information</span>
                </div>

                <div className="sam-form-row sam-form-row--3col">
                  <div className="sam-form-group">
                    <label htmlFor="student-class">
                      Class <span className="sam-req">*</span>
                    </label>
                    <select
                      id="student-class"
                      required
                      value={formData.classId}
                      onChange={(e) => handleClassChange(e.target.value)}
                    >
                      <option value="" disabled>Select Class</option>
                      {masterData?.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Class {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sam-form-group">
                    <label htmlFor="student-section">
                      Section <span className="sam-req">*</span>
                    </label>
                    <select
                      id="student-section"
                      required
                      value={formData.sectionId}
                      onChange={(e) => setFormData({ ...formData, sectionId: e.target.value })}
                    >
                      <option value="" disabled>Select Section</option>
                      {modalSections.map((sec) => (
                        <option key={sec.id} value={sec.id}>
                          Section {sec.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sam-form-group">
                    <label htmlFor="student-roll">
                      Roll Number{' '}
                      {modalMode === 'add' ? (
                        <span className="sam-req">*</span>
                      ) : (
                        <span className="sam-opt">(Optional if unassigned)</span>
                      )}
                    </label>
                    <input
                      id="student-roll"
                      type="number"
                      required={modalMode === 'add'}
                      min={1}
                      placeholder={modalMode === 'edit' && !formData.rollNumber ? 'Not assigned' : 'e.g. 1'}
                      value={formData.rollNumber}
                      onChange={(e) => setFormData({ ...formData, rollNumber: e.target.value })}
                    />
                  </div>
                </div>

                <div className="sam-form-row">
                  <div className="sam-form-group sam-form-group--full">
                    <label htmlFor="student-admission-number">
                      Admission Number <span className="sam-badge-readonly">Read-Only</span>
                    </label>
                    <input
                      id="student-admission-number"
                      type="text"
                      readOnly
                      className="sam-input--readonly"
                      value={
                        modalMode === 'add'
                          ? computeAdmissionNumberPreview(formData.fullName, formData.contactPhone)
                          : formData.admissionNumber
                      }
                    />
                    <span className="sam-field-hint">
                      {modalMode === 'add'
                        ? 'Generated automatically from first 4 letters of name + last 4 digits of mobile.'
                        : 'Permanent School Identity & Login ID — Cannot be modified.'}
                    </span>
                  </div>
                </div>
              </div>

              {/* SECTION 3: Guardian Information */}
              <div className="sam-form-section">
                <div className="sam-form-section__header">
                  <Phone size={15} />
                  <span>Guardian Information</span>
                </div>

                <div className="sam-form-row sam-form-row--2col">
                  <div className="sam-form-group">
                    <label htmlFor="student-guardian-name">
                      Guardian's Name <span className="sam-req">*</span>
                    </label>
                    <input
                      id="student-guardian-name"
                      type="text"
                      required
                      placeholder="e.g. Asif Ali"
                      value={formData.fatherGuardianName}
                      onChange={(e) => setFormData({ ...formData, fatherGuardianName: e.target.value })}
                    />
                  </div>

                  <div className="sam-form-group">
                    <label htmlFor="student-contact-phone">
                      Mobile Number <span className="sam-req">*</span>
                    </label>
                    <input
                      id="student-contact-phone"
                      type="tel"
                      required
                      maxLength={10}
                      placeholder="10-digit mobile number"
                      value={formData.contactPhone}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                        setFormData((prev) => ({
                          ...prev,
                          contactPhone: val,
                          admissionNumber:
                            modalMode === 'add'
                              ? computeAdmissionNumberPreview(prev.fullName, val)
                              : prev.admissionNumber,
                        }));
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 4: Address */}
              <div className="sam-form-section">
                <div className="sam-form-section__header">
                  <MapPin size={15} />
                  <span>Address</span>
                </div>

                <div className="sam-form-row">
                  <div className="sam-form-group sam-form-group--full">
                    <label htmlFor="student-address">
                      Full Address <span className="sam-req">*</span>
                    </label>
                    <textarea
                      id="student-address"
                      required
                      rows={2}
                      placeholder="Street, Village/Colony, Post Office, City, PIN..."
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Form Actions */}
              <div className="sam-modal__actions">
                <button
                  type="button"
                  className="sam-btn sam-btn--outline"
                  onClick={() => setIsModalOpen(false)}
                  disabled={formSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="sam-btn sam-btn--primary"
                  id="btn-save-student"
                  disabled={formSubmitting}
                >
                  {formSubmitting ? (
                    <>
                      <Loader2 size={14} style={{ animation: 'sam-spin 0.8s linear infinite' }} />
                      {modalMode === 'add' ? 'Creating Student...' : 'Updating Student...'}
                    </>
                  ) : modalMode === 'add' ? (
                    <>
                      <Sparkles size={14} />
                      + Add Student
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      Update Student
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
