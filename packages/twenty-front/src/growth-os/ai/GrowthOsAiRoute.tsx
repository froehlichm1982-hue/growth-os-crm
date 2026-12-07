import { type ReactNode } from 'react';

import { useIsAiEnabled } from '~/growth-os/ai/useIsAiEnabled';
import { NotFound } from '~/pages/not-found/NotFound';

// Growth OS: AI pages (the full-page AI chat) answer the normal 404 page while
// GROWTH_OS_AI_ENABLED is off, as if they did not exist.
export const GrowthOsAiRoute = ({ children }: { children: ReactNode }) => {
  const isAiEnabled = useIsAiEnabled();

  return isAiEnabled ? <>{children}</> : <NotFound />;
};
