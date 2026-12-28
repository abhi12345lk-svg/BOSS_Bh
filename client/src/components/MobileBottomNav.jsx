import { NavLink, useLocation } from 'react-router-dom';
import { Bell, CalendarDays, CheckSquare, LayoutDashboard, Menu } from 'lucide-react';

const MobileBottomNav = ({ onOpenMenu }) => {
  const location = useLocation();
  const items = [
    { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
    { to: '/tasks', label: 'Tasks', icon: CheckSquare },
    { to: '/schedule', label: 'Schedule', icon: CalendarDays },
    { to: '/reminders', label: 'Alerts', icon: Bell },
  ];

  const isActive = (to) => {
    if (to === '/tasks') return location.pathname.startsWith('/tasks');
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  return (
    <nav className="ins-bottom-nav" aria-label="Main navigation">
      {items.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={`ins-bottom-nav-item ${isActive(to) ? 'ins-bottom-nav-item-active' : ''}`}
        >
          <Icon size={22} strokeWidth={isActive(to) ? 2.25 : 2} />
          <span>{label}</span>
        </NavLink>
      ))}
      <button
        type="button"
        className={`ins-bottom-nav-item ${
          location.pathname.startsWith('/settings') || location.pathname.startsWith('/business-heads')
            ? 'ins-bottom-nav-item-active'
            : ''
        }`}
        onClick={onOpenMenu}
        aria-label="Open menu for settings and more"
      >
        <Menu size={22} />
        <span>Menu</span>
      </button>
    </nav>
  );
};

export default MobileBottomNav;