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
      ? 'settings layout route: AI settings pages render'
      : 'settings layout route: /settings/ai and its sub-pages are the 404 page',
    () => {
      for (const path of [
        '/settings/ai',
        '/settings/ai/agents/a1',
        '/settings/functions/f1',
      ]) {
        const { unmount } = render(
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route
                path="/settings"
                element={
                  <GrowthOsAiRoute>
                    <Outlet />
                  </GrowthOsAiRoute>
                }
              >
                <Route path="ai" element={<div>ai-settings-page</div>} />
                <Route
                  path="ai/agents/:agentId"
                  element={<div>ai-settings-page</div>}
                />
                <Route
                  path="functions/:logicFunctionId"
                  element={<div>ai-settings-page</div>}
                />
              </Route>
            </Routes>
          </MemoryRouter>,
          { wrapper: Wrapper },
        );

        expect(screen.queryByText('ai-settings-page') !== null).toBe(
          isAiEnabled,
        );
        expect(screen.queryByText('not-found-page') !== null).toBe(
          !isAiEnabled,
        );
        unmount();
      }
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
