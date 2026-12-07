import { GrowthOsBillingClient } from 'src/engine/core-modules/growth-os/growth-os-billing.client';
import { resetGrowthOsBillingSecretCache } from 'src/engine/core-modules/growth-os/growth-os.config';

// growth-os-billing answers POST /v1/accounts with 201 for a new AND an existing account
// (T21 on go.crm. 2026-12-07); every 2xx is a success for the CRM client.
describe('billing client accepts every 2xx', () => {
  const saved = { ...process.env };
  const realFetch = global.fetch;

  beforeEach(() => {
    process.env.GROWTH_OS_BILLING_URL = 'http://127.0.0.1:4010';
    process.env.GROWTH_OS_BILLING_WEBHOOK_SECRET = 'test-secret';
    delete process.env.MODULE_CRM_WEBHOOK_SECRET_FILE;
    delete process.env.MODULE_CRM_WEBHOOK_SECRET;
    resetGrowthOsBillingSecretCache();
  });

  afterEach(() => {
    process.env = { ...saved };
    global.fetch = realFetch;
    resetGrowthOsBillingSecretCache();
  });

  const answer = (status: number, body: unknown) => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    }) as never;
  };

  it.each([200, 201, 202])(
    '%i with a JSON body is a success',
    async (status) => {
      answer(status, { account_id: 'acc_1', organisation_id: 'org_1' });

      await expect(
        new GrowthOsBillingClient().request('POST', '/v1/accounts', {
          product: 'crm',
        }),
      ).resolves.toMatchObject({ account_id: 'acc_1' });
    },
  );

  it('204 is a success without a body', async () => {
    answer(204, undefined);

    await expect(
      new GrowthOsBillingClient().request('POST', '/crm/seats', {}),
    ).resolves.toEqual({});
  });

  it.each([400, 409, 500])('%i is an error', async (status) => {
    answer(status, { error: 'nope' });

    await expect(
      new GrowthOsBillingClient().request('POST', '/v1/accounts', {}),
    ).rejects.toMatchObject({ status, code: 'nope' });
  });
});
