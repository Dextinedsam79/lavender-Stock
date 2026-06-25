import React from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { Package, LayoutDashboard, LogOut, List, Bell, Users } from 'lucide-react';

export const Layout: React.FC = () => {
  const { role } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const navItems = [
    { name: 'Dashboard', path: '/', icon: <LayoutDashboard size={20} />, roles: ['admin', 'user'] },
    { name: 'Products', path: '/products', icon: <Package size={20} />, roles: ['admin'] },
    { name: 'Activity', path: '/activity', icon: <List size={20} />, roles: ['admin', 'user'] },
    { name: 'Users', path: '/users', icon: <Users size={20} />, roles: ['admin'] },
  ];

  const visibleNavItems = navItems.filter(item => item.roles.includes(role || ''));

  return (
    <div className="flex h-screen bg-background text-on-background">
      {/* Sidebar */}
      <div className="w-64 bg-white border-r border-surface-variant flex flex-col hidden md:flex z-10 shadow-[2px_0_12px_rgba(75,0,130,0.02)]">
        <div className="p-6 flex items-center gap-3">
          <div className="h-8 w-8 bg-primary rounded flex items-center justify-center text-on-primary">
            <Package size={18} />
          </div>
          <span className="font-display font-bold text-lg tracking-tight text-primary">LavenderStock</span>
        </div>

        <nav className="flex-1 px-4 space-y-1 mt-4">
          {visibleNavItems.map((item) => {
            const isActive = location.pathname === item.path || (item.path !== '/' && location.pathname.startsWith(item.path));
            return (
              <Link
                key={item.name}
                to={item.path}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                  isActive 
                    ? 'bg-primary-container text-on-primary-container' 
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`}
              >
                {item.icon}
                {item.name}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-surface-variant">
          <button
            onClick={handleSignOut}
            className="flex items-center gap-3 px-3 py-2.5 w-full rounded-md text-sm font-medium text-error hover:bg-error-container hover:text-on-error-container transition-colors"
          >
            <LogOut size={20} />
            Sign Out
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-surface-variant flex items-center justify-between px-6 z-0">
          <div className="md:hidden">
             <span className="font-display font-bold text-lg text-primary">LavenderStock</span>
          </div>
          <div className="flex items-center gap-4 ml-auto">
             <button className="text-on-surface-variant hover:text-primary transition-colors relative">
               <Bell size={20} />
               <span className="absolute top-0 right-0 h-2 w-2 bg-error rounded-full"></span>
             </button>
             <div className="h-8 w-8 bg-surface-container-highest rounded-full flex items-center justify-center text-on-surface font-medium border border-outline-variant">
               {role === 'admin' ? 'A' : 'U'}
             </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-auto bg-surface-bright">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
