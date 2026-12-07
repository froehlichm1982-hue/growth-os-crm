import { isAiEnabledState } from '@/client-config/states/isAiEnabledState';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';

// Growth OS: true only when the server runs with GROWTH_OS_AI_ENABLED=true.
export const useIsAiEnabled = (): boolean =>
  useAtomStateValue(isAiEnabledState);
