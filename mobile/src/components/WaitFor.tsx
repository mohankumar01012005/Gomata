import type { ReactNode } from 'react';
import { Screen } from './Screen';
import { QueryBoundary, type QueryLike } from './states';

/** For forms: shows a loading or error page until the data is there, then the form itself. */
export function WaitFor({
  title,
  queries,
  children,
}: {
  title: string;
  queries: QueryLike[];
  children: ReactNode;
}) {
  if (queries.every(q => !q.isPending && !q.isError)) return children;
  return (
    <Screen title={title}>
      <QueryBoundary queries={queries}>{null}</QueryBoundary>
    </Screen>
  );
}
