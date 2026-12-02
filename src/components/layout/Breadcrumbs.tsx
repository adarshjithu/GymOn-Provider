import { useLocation, Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export function Breadcrumbs() {
  const location = useLocation();
  const p = location.pathname;

  const isTopLevel =
    p === '/' ||
    p === '/dashboard' ||
    p === '/analysis' ||
    p === '/gyms' ||
    p === '/leads' ||
    p === '/profile' ||
    p === '/users';

  if (isTopLevel) {
    return null;
  }

  const crumbs: { label: string; path?: string }[] = [];

  if (p.startsWith('/gyms')) {
    crumbs.push({ label: 'My Gyms', path: '/gyms' });
    if (p === '/gyms/new') {
      crumbs.push({ label: 'Add New Gym' });
    } else if (p.endsWith('/edit')) {
      const slug = p.split('/').filter(Boolean)[1];
      if (slug) {
        crumbs.push({ label: 'Gym Details', path: `/gyms/${slug}` });
      }
      crumbs.push({ label: 'Edit Gym' });
    } else {
      crumbs.push({ label: 'Gym Details' });
    }
  } else if (p.startsWith('/leads/')) {
    crumbs.push({ label: 'Customer Leads', path: '/leads' });
    crumbs.push({ label: 'Lead Details' });
  }

  if (crumbs.length <= 1) {
    return null;
  }

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex items-center space-x-1.5 text-xs font-medium text-slate-500 overflow-x-auto no-scrollbar py-0.5 -mt-1"
    >
      {crumbs.map((crumb, index) => {
        const isLast = index === crumbs.length - 1;
        return (
          <div key={crumb.label + index} className="flex items-center space-x-1.5 shrink-0">
            {index > 0 && <ChevronRight className="h-3 w-3 text-slate-300 shrink-0" />}
            {isLast ? (
              <span className="font-semibold text-slate-800 tracking-tight">{crumb.label}</span>
            ) : (
              <Link
                to={crumb.path || '#'}
                className="text-slate-500 hover:text-[#008C8E] transition-colors"
              >
                {crumb.label}
              </Link>
            )}
          </div>
        );
      })}
    </nav>
  );
}
