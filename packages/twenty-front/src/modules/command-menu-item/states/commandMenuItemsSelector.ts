import { isAiEnabledState } from '@/client-config/states/isAiEnabledState';
import { metadataStoreState } from '@/metadata-store/states/metadataStoreState';
import { type FlatCommandMenuItem } from '@/metadata-store/types/FlatCommandMenuItem';
import { type FlatFrontComponent } from '@/metadata-store/types/FlatFrontComponent';
import { createAtomSelector } from '@/ui/utilities/state/jotai/utils/createAtomSelector';
import { isDefined } from 'twenty-shared/utils';
import { type CommandMenuItemFieldsFragment } from '~/generated-metadata/graphql';
import { filterGrowthOsAiCommandMenuItems } from '~/growth-os/ai/growthOsAiGate';

export const commandMenuItemsSelector = createAtomSelector<
  CommandMenuItemFieldsFragment[]
>({
  key: 'commandMenuItemsSelector',
  get: ({ get }) => {
    const commandMenuItems = get(metadataStoreState, 'commandMenuItems')
      .current as FlatCommandMenuItem[];
    const flatFrontComponents = get(metadataStoreState, 'frontComponents')
      .current as FlatFrontComponent[];

    const frontComponentsById = new Map(
      flatFrontComponents.map((frontComponent) => [
        frontComponent.id,
        frontComponent,
      ]),
    );

    // Growth OS: no AI commands while GROWTH_OS_AI_ENABLED is off.
    return filterGrowthOsAiCommandMenuItems(
      commandMenuItems,
      get(isAiEnabledState),
    )
      .filter((item) => item.isActive)
      .map((item) => ({
        ...item,
        frontComponent: isDefined(item.frontComponentId)
          ? (frontComponentsById.get(item.frontComponentId) ??
            item.frontComponent ??
            null)
          : null,
      })) as CommandMenuItemFieldsFragment[];
  },
});
