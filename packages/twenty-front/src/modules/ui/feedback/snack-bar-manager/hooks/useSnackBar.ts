import { useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';

import { SnackBarVariant } from '@/ui/feedback/snack-bar-manager/components/SnackBar';
import { SnackBarComponentInstanceContext } from '@/ui/feedback/snack-bar-manager/contexts/SnackBarComponentInstanceContext';
import {
  snackBarInternalComponentState,
  type SnackBarOptions,
} from '@/ui/feedback/snack-bar-manager/states/snackBarInternalComponentState';
import { buildErrorAction } from '@/ui/feedback/snack-bar-manager/utils/buildErrorAction';
import { useAvailableComponentInstanceIdOrThrow } from '@/ui/utilities/state/component-state/hooks/useAvailableComponentInstanceIdOrThrow';
import { type ErrorLike } from '@apollo/client';
import { t } from '@lingui/core/macro';
import { useStore } from 'jotai';
import { growthOsSessionExpiredState } from '~/growth-os/session/growthOsSessionExpiredState';
import { isDefined } from 'twenty-shared/utils';
import { getErrorMessageFromApolloError } from '~/utils/get-error-message-from-apollo-error.util';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath } from 'twenty-shared/utils';
import {
  GROWTH_OS_PLAN_LIMIT_DEDUPE_KEY,
  isGrowthOsPlanLimitMessage,
} from '~/growth-os/plan/growthOsPlanLimitEvents';

export const useSnackBar = () => {
  const componentInstanceId = useAvailableComponentInstanceIdOrThrow(
    SnackBarComponentInstanceContext,
  );

  const store = useStore();

  const handleSnackBarClose = useCallback(
    (id: string) => {
      store.set(
        snackBarInternalComponentState.atomFamily({
          instanceId: componentInstanceId,
        }),
        (prevState) => ({
          ...prevState,
          queue: prevState.queue.filter((snackBar) => snackBar.id !== id),
        }),
      );
    },
    [componentInstanceId, store],
  );

  const setSnackBarQueue = useCallback(
    (newValue: SnackBarOptions) =>
      store.set(
        snackBarInternalComponentState.atomFamily({
          instanceId: componentInstanceId,
        }),
        (prev) => {
          // While the session-expired modal is open, failed queries are
          // expected; it already tells the person what to do.
          if (
            newValue.variant === SnackBarVariant.Error &&
            isDefined(store.get(growthOsSessionExpiredState.atom))
          ) {
            return prev;
          }

          if (
            isDefined(newValue.dedupeKey) &&
            prev.queue.some(
              (snackBar) => snackBar.dedupeKey === newValue.dedupeKey,
            )
          ) {
            return prev;
          }

          if (prev.queue.length >= prev.maxQueue) {
            return {
              ...prev,
              queue: [...prev.queue.slice(1), newValue] as SnackBarOptions[],
            };
          }

          return {
            ...prev,
            queue: [...prev.queue, newValue] as SnackBarOptions[],
          };
        },
      ),
    [componentInstanceId, store],
  );

  const enqueueSuccessSnackBar = useCallback(
    ({
      message,
      options,
    }: {
      message: string;
      options?: Omit<SnackBarOptions, 'message' | 'id'>;
    }) => {
      setSnackBarQueue({
        id: uuidv4(),
        message,
        ...options,
        variant: SnackBarVariant.Success,
      });
    },
    [setSnackBarQueue],
  );

  const enqueueInfoSnackBar = useCallback(
    ({
      message,
      options,
    }: {
      message: string;
      options?: Omit<SnackBarOptions, 'message' | 'id'>;
    }) => {
      setSnackBarQueue({
        id: uuidv4(),
        message,
        ...options,
        variant: SnackBarVariant.Info,
      });
    },
    [setSnackBarQueue],
  );

  const enqueueWarningSnackBar = useCallback(
    ({
      message,
      options,
    }: {
      message: string;
      options?: Omit<SnackBarOptions, 'message' | 'id'>;
    }) => {
      setSnackBarQueue({
        id: uuidv4(),
        message,
        ...options,
        variant: SnackBarVariant.Warning,
      });
    },
    [setSnackBarQueue],
  );

  const enqueueErrorSnackBar = useCallback(
    ({
      apolloError,
      message,
      options,
    }: (
      | { apolloError: ErrorLike; message?: never }
      | { apolloError?: never; message?: string }
    ) & {
      options?: Omit<SnackBarOptions, 'message' | 'id'>;
    }) => {
      if (apolloError?.name === 'AbortError') {
        return;
      }

      const errorMessage = message
        ? message
        : apolloError
          ? getErrorMessageFromApolloError(apolloError)
          : t`An error occurred.`;

      // Growth OS: plan limits are a warning with a way out, shown once.
      if (isGrowthOsPlanLimitMessage(errorMessage)) {
        setSnackBarQueue({
          id: uuidv4(),
          message: errorMessage,
          dedupeKey: GROWTH_OS_PLAN_LIMIT_DEDUPE_KEY,
          buttonLabel: t`See plans`,
          buttonTo: getSettingsPath(SettingsPath.Billing),
          duration: 8000,
          variant: SnackBarVariant.Warning,
        });

        return;
      }

      const errorAction = buildErrorAction(apolloError);

      setSnackBarQueue({
        id: uuidv4(),
        message: errorMessage,
        ...errorAction,
        ...options,
        variant: SnackBarVariant.Error,
      });
    },
    [setSnackBarQueue],
  );

  return {
    handleSnackBarClose,
    enqueueSuccessSnackBar,
    enqueueErrorSnackBar,
    enqueueInfoSnackBar,
    enqueueWarningSnackBar,
  };
};
