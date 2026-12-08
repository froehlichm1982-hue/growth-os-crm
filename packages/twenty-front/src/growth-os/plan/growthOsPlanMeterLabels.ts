import { plural } from '@lingui/core/macro';

// Plan page usage meters: the label agrees with the number it stands next to,
// the limit ("1 / 3 Pipelines") or, without a limit, the count ("1 Pipeline").
export const getGrowthOsMeterCount = (used: number, limit: number | null) =>
  limit ?? used;

export const getGrowthOsUserMeterLabel = (userCount: number) =>
  plural(userCount, { one: 'User', other: 'Users' });

export const getGrowthOsPipelineMeterLabel = (pipelineCount: number) =>
  plural(pipelineCount, { one: 'Pipeline', other: 'Pipelines' });
