import { CronRegisterAllCommand } from 'src/database/commands/cron-register-all.command';
import { GROWTH_OS_STRIPPED_ENTERPRISE_CRON_NAMES } from 'src/engine/core-modules/growth-os/enterprise/growth-os-stripped-enterprise-crons.constant';

// The AGPL build has no Enterprise code: these cron commands are stubs that throw. Registration must skip them with
// one debug line each (no "Failed to register" error) and still register every other cron.
describe('cron registration in the AGPL build', () => {
  const run = async () => {
    const commands: Record<string, { run: jest.Mock }> = {};
    const logger = {
      log: jest.fn(),
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    };
    const target = Object.create(CronRegisterAllCommand.prototype);

    target.logger = logger;
    // Every feature switch on, so billing / signing-key crons would be registered too.
    target.twentyConfigService = { get: jest.fn(() => 'true') };
    const self = new Proxy(target, {
      get: (t, prop: string) => {
        if (prop in t) return t[prop];
        if (prop.endsWith('CronCommand')) {
          commands[prop] ??= {
            run: jest.fn(async () => {
              if (
                /^(eventLogCleanup|enterpriseKeyValidation|rotateSigningKeys|applicationRecurringCharge)CronCommand$/.test(
                  prop,
                )
              ) {
                throw new Error('Enterprise feature was removed');
              }
            }),
          };

          return commands[prop];
        }

        return undefined;
      },
    });

    await CronRegisterAllCommand.prototype.run.call(self);

    return { commands, logger };
  };

  it('skips the stubbed Enterprise crons with one debug line each, never calls them, logs no error', async () => {
    const { commands, logger } = await run();

    for (const prop of [
      'eventLogCleanupCronCommand',
      'enterpriseKeyValidationCronCommand',
      'rotateSigningKeysCronCommand',
      'applicationRecurringChargeCronCommand',
    ]) {
      expect(commands[prop]?.run ?? jest.fn()).not.toHaveBeenCalled();
    }
    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.debug).toHaveBeenCalledTimes(
      GROWTH_OS_STRIPPED_ENTERPRISE_CRON_NAMES.size,
    );
    expect(logger.debug.mock.calls.map((c) => c[0]).join('\n')).toMatch(
      /Skipping EventLogCleanup cron job \(Enterprise feature/,
    );
    expect(
      logger.log.mock.calls.map((c) => String(c[0])).join('\n'),
    ).not.toMatch(/EventLogCleanup|EnterpriseKeyValidation/);
  });

  it('still registers the other crons', async () => {
    const { commands } = await run();

    expect(commands.trashCleanupCronCommand.run).toHaveBeenCalledTimes(1);
    expect(commands.userSessionCleanupCronCommand.run).toHaveBeenCalledTimes(1);
    expect(
      Object.values(commands).filter((c) => c.run.mock.calls.length === 1)
        .length,
    ).toBeGreaterThan(10);
  });
});
