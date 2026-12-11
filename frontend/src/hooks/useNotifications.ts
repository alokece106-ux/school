// ============================================
// JPID PUBLIC SCHOOL — useNotifications Hook
// ============================================

import { useContext } from 'react';
import { NotificationContext } from '../contexts/NotificationContext';

export function useNotifications() {
  return useContext(NotificationContext);
}
