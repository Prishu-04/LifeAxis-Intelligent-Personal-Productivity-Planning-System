import { notFound } from 'next/navigation';
import { routeTitle } from '@/features/preview/routes';
import { Workspace } from '@/features/local/workspace';

export function generateStaticParams() {
  return ['today','tasks','calendar','settings','onboarding'].map(name => ({ path: [name] }));
}

type Props = { params: Promise<{ path: string[] }> };

export async function generateMetadata({ params }: Props) {
  return { title: `${routeTitle((await params).path) ?? 'Page unavailable'} · LifeAxis` };
}

export default async function Page({ params }: Props) {
  const { path } = await params;
  const title = routeTitle(path);
  if (!title) notFound();
  return <Workspace title={title} />;
}
