import { ForbiddenException } from '@nestjs/common';

import { type MessageDescriptor, setupI18n } from '@lingui/core';
import { compileMessage } from '@lingui/message-utils/compileMessage';
import { SOURCE_LOCALE } from 'twenty-shared/translations';

import { messages as enMessages } from 'src/engine/core-modules/i18n/locales/generated/en';

export const GROWTH_OS_PLAN_LIMIT_SUB_CODE = 'GROWTH_OS_PLAN_LIMIT';
export const GROWTH_OS_MESSAGE_SUB_CODE = 'GROWTH_OS_MESSAGE';

// English rendering of a Growth OS message descriptor. The English text stays
// the exception message (REST body, logs, API clients); the descriptor is the
// userFriendlyMessage the GraphQL error handler renders in the user's locale.
const englishI18n = setupI18n({
  locale: SOURCE_LOCALE,
  messages: { [SOURCE_LOCALE]: enMessages },
});

englishI18n.setMessagesCompiler(compileMessage);

export const renderGrowthOsMessageInEnglish = (
  message: MessageDescriptor,
): string => englishI18n._(message);

// HttpException on purpose: REST answers 403 JSON with the English message;
// GraphQL turns it into a FORBIDDEN error whose extensions carry the
// translated userFriendlyMessage and subCode GROWTH_OS_PLAN_LIMIT.
export class GrowthOsPlanLimitException extends ForbiddenException {
  readonly userFriendlyMessage: MessageDescriptor;
  readonly subCode = GROWTH_OS_PLAN_LIMIT_SUB_CODE;

  constructor(
    message: MessageDescriptor,
    readonly limit: string,
  ) {
    const english = renderGrowthOsMessageInEnglish(message);

    super({
      statusCode: 403,
      error: 'GROWTH_OS_PLAN_LIMIT',
      limit,
      message: english,
    });
    this.userFriendlyMessage = message;
  }
}
