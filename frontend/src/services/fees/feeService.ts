// ============================================
// JPID PUBLIC SCHOOL — Fee Service (Frontend)
// ============================================
// Communicates with backend /api/fees endpoints to retrieve
// student fee profiles, month-wise ledgers, payments,
// dashboard metrics, and defaulter reports.
// ============================================

import type {
  FeeDashboardMetrics,
  StudentFeeSummary,
  StudentFeeProfile,
  FeePaymentRecord,
  DefaulterRecord,
  StudentFeeListFilters,
  CreatePaymentInput,
} from '../../types/feeTypes';
import { supabase, isFrontendSupabaseConfigured } from '../../lib/supabase';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (isFrontendSupabaseConfigured) {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
        return headers;
      }
    } catch (e) {
      console.warn('Could not read session token:', e);
    }
  }

  // Check stored auth token from login
  const storedToken = localStorage.getItem('jpid_auth_token');
  if (storedToken) {
    headers['Authorization'] = `Bearer ${storedToken}`;
    return headers;
  }

  // Check stored user object
  const storedUser = localStorage.getItem('jpid_auth_user');
  if (storedUser) {
    try {
      const parsed = JSON.parse(storedUser);
      if (parsed?.token) {
        headers['Authorization'] = `Bearer ${parsed.token}`;
        return headers;
      }
      if (parsed?.role === 'admin') {
        headers['Authorization'] = 'Bearer dev-admin-token';
      }
    } catch {
      // ignore
    }
  }

  return headers;
}

export const FeeService = {
  /**
   * 1. Retrieve aggregated admin fee dashboard metrics
   */
  async getDashboardMetrics(): Promise<FeeDashboardMetrics> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/fees/dashboard`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch fee dashboard metrics (HTTP ${response.status})`);
    }

    const json = await response.json();
    return json.data;
  },

  /**
   * 2. Search student directory with filters & pagination
   */
  async searchStudents(filters: StudentFeeListFilters = {}): Promise<{
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    data: StudentFeeSummary[];
  }> {
    const headers = await getAuthHeaders();
    const params = new URLSearchParams();

    if (filters.search) params.append('search', filters.search);
    if (filters.class && filters.class !== 'ALL') params.append('class', filters.class);
    if (filters.section && filters.section !== 'ALL') params.append('section', filters.section);
    if (filters.feeStatus && filters.feeStatus !== 'ALL') params.append('feeStatus', filters.feeStatus);
    if (filters.page) params.append('page', String(filters.page));
    if (filters.limit) params.append('limit', String(filters.limit));

    const url = `${API_BASE_URL}/fees/students?${params.toString()}`;
    const response = await fetch(url, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      throw new Error(`Failed to search student fee records (HTTP ${response.status})`);
    }

    return await response.json();
  },

  /**
   * 3. Get Student Fee Profile (Summary, Structure, Month-wise Ledger, Payment Receipts)
   */
  async getStudentProfile(studentIdOrAdm: string): Promise<StudentFeeProfile> {
    const headers = await getAuthHeaders();
    const encoded = encodeURIComponent(studentIdOrAdm.trim());
    const response = await fetch(`${API_BASE_URL}/fees/students/${encoded}`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ message: 'Failed to fetch student profile' }));
      throw new Error(err.message || `Failed to fetch student profile (HTTP ${response.status})`);
    }

    const json = await response.json();
    return json.data;
  },

  /**
   * 3b. Get Authenticated Student's Own Fee Profile (Derived server-side from auth.uid())
   * Client does not supply studentId/admissionNumber.
   */
  async getMyFeeProfile(): Promise<StudentFeeProfile> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/fees/students/me`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ message: 'Failed to fetch student fee profile' }));
      throw new Error(err.message || `Failed to fetch fee profile (HTTP ${response.status})`);
    }

    const json = await response.json();
    return json.data;
  },

  /**
   * 4. Get Payment Details with itemized allocation breakdown
   */
  async getPaymentDetails(paymentIdOrReceipt: string): Promise<FeePaymentRecord> {
    const headers = await getAuthHeaders();
    const encoded = encodeURIComponent(paymentIdOrReceipt.trim());
    const response = await fetch(`${API_BASE_URL}/fees/payments/${encoded}`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch payment details (HTTP ${response.status})`);
    }

    const json = await response.json();
    return json.data;
  },

  /**
   * 4b. Get Recent Payment Transactions
   */
  async getRecentPayments(limit: number = 20): Promise<{
    total: number;
    data: FeePaymentRecord[];
  }> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/fees/payments?limit=${limit}`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch recent payments (HTTP ${response.status})`);
    }

    return await response.json();
  },

  /**
   * 5. Get List of Defaulters
   */
  async getDefaulters(): Promise<{
    total: number;
    data: DefaulterRecord[];
  }> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/fees/defaulters`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch defaulters list (HTTP ${response.status})`);
    }

    return await response.json();
  },

  /**
   * 6. Record New Fee Payment Transaction
   * Receipt number is auto-generated by the backend.
   */
  async recordPayment(input: CreatePaymentInput): Promise<FeePaymentRecord> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/fees/payments`, {
      method: 'POST',
      headers,
      body: JSON.stringify(input),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ message: 'Failed to record payment' }));
      throw new Error(err.message || `Payment recording failed (HTTP ${response.status})`);
    }

    const json = await response.json();
    return json.data;
  },

  /**
   * 7. Get the next auto-generated receipt number from the backend
   */
  async getNextReceiptNumber(): Promise<string> {
    const headers = await getAuthHeaders();
    const response = await fetch(`${API_BASE_URL}/fees/next-receipt`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      throw new Error(`Failed to get receipt number (HTTP ${response.status})`);
    }

    const json = await response.json();
    return json.receiptNumber as string;
  },
};
