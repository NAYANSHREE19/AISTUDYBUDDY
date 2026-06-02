import { Link, useLocation, useNavigate } from 'react-router-dom';
import './Navbar.css';

export default function Navbar() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const user      = JSON.parse(localStorage.getItem('user') || '{}');

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/auth');
  };

  return (
    <nav className="navbar">
      <div className="navbar-inner">
        {/* Logo */}
        <Link to="/dashboard" className="navbar-logo">
          <span className="logo-icon">🧠</span>
          <span className="logo-text">
            Study<span className="gradient-text">Buddy</span>
          </span>
        </Link>

        {/* Nav links (hide on feature pages) */}
        <div className="navbar-links">
          <Link
            to="/dashboard"
            className={`nav-link ${location.pathname === '/dashboard' ? 'active' : ''}`}
          >
            📚 My PDFs
          </Link>
        </div>

        {/* User */}
        <div className="navbar-user">
          <div className="user-avatar">
            {user.name?.[0]?.toUpperCase() || 'U'}
          </div>
          <span className="user-name">{user.name || 'User'}</span>
          <button className="btn btn-ghost btn-sm" onClick={logout} id="logout-btn">
            Sign Out
          </button>
        </div>
      </div>
    </nav>
  );
}
