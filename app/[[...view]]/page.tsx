import { notFound } from 'next/navigation';
import { Dashboard } from '../dashboard';

export default async function Page({ params }: { params: Promise<{ view?: string[] }> }) {
  const { view = [] } = await params;
  if (view.length > 1 || view[0] && !['agents', 'messages', 'evaluation', 'tech-stack', 'concepts', 'mcp'].includes(view[0])) notFound();
  return <Dashboard />;
}
