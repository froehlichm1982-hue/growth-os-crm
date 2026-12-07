import { GrowthOsBillingService } from 'src/engine/core-modules/growth-os/growth-os-billing.service';

// GROWTH_OS_BILLING_TEST_CLOCK is for real-service TEST runs only (docs/growth-os/BILLING-TEST-RUN.md):
// off by default, so production never sends test_clock.
describe('account creation and the optional test clock', () => {
  const saved = process.env.GROWTH_OS_BILLING_TEST_CLOCK;

  afterEach(() => {
    if (saved === undefined) delete process.env.GROWTH_OS_BILLING_TEST_CLOCK;
    else process.env.GROWTH_OS_BILLING_TEST_CLOCK = saved;
  });

  const run = async () => {
    const request = jest
      .fn()
      .mockResolvedValue({ account_id: 'acc_1', organisation_id: 'org_1' });
    const entitlements = {
      getBillingAccount: jest.fn().mockResolvedValue(null),
      getBillingContact: jest.fn().mockResolvedValue({
        email: 'owner@example.com',
        workspaceName: 'Acme',
        locale: 'en',
      }),
      saveBillingAccount: jest.fn().mockResolvedValue(undefined),
    };
    const service = new GrowthOsBillingService(
      { isLive: () => true, request } as never,
      entitlements as never,
    );

    await service.ensureAccount('ws-1');

    return request.mock.calls[0] as [string, string, Record<string, unknown>];
  };

  it('does not send test_clock by default', async () => {
    delete process.env.GROWTH_OS_BILLING_TEST_CLOCK;
    const [method, path, body] = await run();

    expect([method, path]).toEqual(['POST', '/v1/accounts']);
    expect(body).toMatchObject({
      product: 'crm',
      external_user_id: 'ws-1',
      trial: true,
    });
    expect(body).not.toHaveProperty('test_clock');
  });

  it('does not send test_clock for any value other than exactly "true"', async () => {
    process.env.GROWTH_OS_BILLING_TEST_CLOCK = '1';
    expect((await run())[2]).not.toHaveProperty('test_clock');
  });

  it('sends test_clock:true when GROWTH_OS_BILLING_TEST_CLOCK=true', async () => {
    process.env.GROWTH_OS_BILLING_TEST_CLOCK = 'true';
    expect((await run())[2]).toMatchObject({
      product: 'crm',
      trial: true,
      test_clock: true,
    });
  });
});
