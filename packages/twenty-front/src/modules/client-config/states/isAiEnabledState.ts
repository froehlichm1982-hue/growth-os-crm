import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

// Growth OS: the one AI switch (client-config isAiEnabled = GROWTH_OS_AI_ENABLED on the server).
// false (default, also before the config loads) = no AI anywhere in the UI.
export const isAiEnabledState = createAtomState<boolean>({
  key: 'isAiEnabledState',
  defaultValue: false,
});
