import { renderHook, render, screen } from '@testing-library/react';
import { Provider as JotaiProvider } from 'jotai';
import { type ReactNode } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';

import { isAiEnabledState } from '@/client-config/states/isAiEnabledState';
import { useOpenAskAiPageInSidePanel } from '@/side-panel/hooks/useOpenAskAiPageInSidePanel';
import {
  jotaiStore,
  resetJotaiStore,
} from '@/ui/utilities/state/jotai/jotaiStore';
import { GrowthOsAiRoute } from '~/growth-os/ai/GrowthOsAiRoute';

const mockNavigateSidePanelMenu = jest.fn();

jest.mock('@/side-panel/hooks/useSidePanelMenu', () => ({
  useSidePanelMenu: () => ({
    navigateSidePanelMenu: mockNavigateSidePanelMenu,
  }),
}));

jest.mock('~/pages/not-found/NotFound', () => ({
  NotFound: () => <div>not-found-page</div>,
}));

jest.mock('~/utils/isCurrentPathAiChatPage', () => ({
  isCurrentPathAiChatPage: () => false,
}));

const Wrapper = ({ children }: { children: ReactNode }) => (
  <JotaiProvider store={jotaiStore}>{children}</JotaiProvider>
);

describe.each([false, true])('GROWTH_OS_AI_ENABLED %s', (isAiEnabled) => {
  beforeEach(() => {
    resetJotaiStore();
    mockNavigateSidePanelMenu.mockClear();
    jotaiStore.set(isAiEnabledState.atom, isAiEnabled);
  });

  it(
    isAiEnabled
      ? 'renders the AI chat page'
      : 'answers /chat with the 404 page',
    () => {
      render(
        <GrowthOsAiRoute>
          <div>ai-chat-page</div>
        </GrowthOsAiRoute>,
        { wrapper: Wrapper },
      );

      expect(screen.queryByText('ai-chat-page') !== null).toBe(isAiEnabled);
      expect(screen.queryByText('not-found-page') !== null).toBe(!isAiEnabled);
    },
  );

  it(
    isAiEnabled
      ? 'opens Ask AI'
      : "never opens Ask AI (the '@' hotkey, setup chat)",
    () => {
      const { result } = renderHook(() => useOpenAskAiPageInSidePanel(), {
        wrapper: Wrapper,
      });

      result.current.openAskAiPage();

      expect(mockNavigateSidePanelMenu).toHaveBeenCalledTimes(
        isAiEnabled ? 1 : 0,
      );
    },
  );
});
