import { Navigate } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { PageHeader } from '../../../components/common/ui/PageHeader';
import { StudentFeeView } from '../../student/StudentFeeView';

export function FeePortal() {
  const { isAuthenticated, user } = useAuth();

  if (isAuthenticated && user?.role === 'admin') {
    return <Navigate to="/admin/fees" replace />;
  }

  return (
    <>
      <PageHeader titleKey="feePortal.title" subtitleKey="feePortal.subtitle" />
      <section className="page-content">
        <div className="container" style={{ padding: '2rem 1rem' }}>
          <StudentFeeView />
        </div>
      </section>
    </>
  );
}
