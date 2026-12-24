import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui';
import { useTitle } from '../hooks';

export default function NotFound() {
  useTitle('Not found');
  return <EmptyState title="Page not found" action={<Link to="/" className="btn primary">Back to home</Link>}>That address doesn’t lead anywhere.</EmptyState>;
}
