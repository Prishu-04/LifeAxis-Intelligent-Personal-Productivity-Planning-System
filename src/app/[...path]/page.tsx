import { notFound } from 'next/navigation';
import { routeTitle } from '@/features/preview/routes';
import { Workspace } from '@/features/local/workspace';
import { Scheduler } from '@/features/local/scheduler';

export function generateStaticParams() {
  return ['today','tasks','calendar','focus','planning','study','university','goals','research','projects','career','settings','onboarding'].map(name => ({ path: [name] }));
}

type Props = { params: Promise<{ path: string[] }> };

export async function generateMetadata({ params }: Props) {
  return { title: `${routeTitle((await params).path) ?? 'Page unavailable'} · LifeAxis` };
}

export default async function Page({ params }: Props) {
  const { path } = await params;
  const title = routeTitle(path);
  if (!title) notFound();
  return title==='Planning' ? <Scheduler/> : <Workspace title={title} detail={path[1]} />;
}
