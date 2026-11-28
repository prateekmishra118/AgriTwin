import { Link } from 'react-router-dom';
import { Panel } from '@/components/Panel';

export function NotFoundPage() {
  return (
    <Panel title="Page not found">
      <p className="m-0 mb-3 text-[13px]">The page you requested does not exist.</p>
      <Link to="/" className="btn btn-primary no-underline">
        BACK TO DASHBOARD
      </Link>
    </Panel>
  );
}
