import { Navigate, Outlet } from 'react-router-dom';
import Navbar from './Navbar';

export default function ProtectedRoute() {
  const token = localStorage.getItem('token');
  if (!token) return <Navigate to="/auth" replace />;
  return (
    <>
      <Navbar />
      <main style={{ flex: 1 }}>
        <Outlet />
      </main>
    </>
  );
}
