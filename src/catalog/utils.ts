import { CheckboxFilter } from '@openedx/paragon';
import capitalize from 'lodash.capitalize';

import type { IntlShape } from '@src/utils';
import type { Aggregations, DataTableFilter } from '@src/data/catalog-search/types';
import type { GetPageTitleProps } from './types';
import messages from './messages';

/**
 * Gets the display name for a language code.
 */
const getLanguageName = (languageCode: string, locale = 'en'): string => {
  try {
    const languageNames = new Intl.DisplayNames([locale], { type: 'language' });
    return languageNames.of(languageCode) || languageCode;
  } catch (error) {
    return capitalize(languageCode);
  }
};

/**
 * Transforms aggregations into filter choices for DataTable.
 */
export const transformAggregationsToFilterChoices = (aggregations: Aggregations | undefined, intl: IntlShape) => {
  if (!aggregations) {
    return [];
  }

  const headerMap: Record<string, string> = {
    org: intl.formatMessage(messages.organizations),
    language: intl.formatMessage(messages.languages),
    modes: intl.formatMessage(messages.courseTypes),
    category: intl.formatMessage(messages.categories),
  };

  return Object.entries(aggregations).map(([key, aggValue]) => {
    const getTermName = (termKey: string) => {
      if (key === 'category' && aggValue.labels?.[termKey]) {
        return aggValue.labels[termKey];
      }

      if (key === 'language') {
        return getLanguageName(termKey, intl.locale);
      }

      if (key === 'org') {
        return termKey;
      }

      return capitalize(termKey);
    };

    const terms = aggValue.terms || {};
    const filterChoices = Object.entries(terms).map(([termKey, count]) => ({
      name: getTermName(termKey),
      number: count,
      value: termKey,
    }));

    return {
      Header: headerMap[key] || capitalize(key),
      accessor: key,
      Filter: CheckboxFilter,
      filter: 'includesValue',
      filterChoices,
    };
  });
};

/**
 * Compares two arrays of filters and returns true if they are the same.
 */
export const compareFilters = (
  filters1: DataTableFilter[] | undefined,
  filters2: DataTableFilter[] | undefined,
): boolean => {
  if (filters1 === filters2) {
    return true;
  }

  if (!filters1 || !filters2) {
    return false;
  }

  if (filters1.length !== filters2.length) {
    return false;
  }

  const createFilterKey = (filter: DataTableFilter) => {
    const sortedValues = [...filter.value].sort().join(',');
    return `${filter.id}:${sortedValues}`;
  };

  const set1 = new Set(filters1.map(createFilterKey));
  const set2 = new Set(filters2.map(createFilterKey));

  return set1.size === set2.size && [...set1].every(key => set2.has(key));
};

/**
 * Determines the appropriate page title based on search state and results.
 */
export const getPageTitle = ({
  intl,
  searchString,
  resultsCount,
}: GetPageTitleProps) => {
  if (!searchString) {
    return intl.formatMessage(messages.explore);
  }

  if ((resultsCount ?? 0) === 0) {
    return intl.formatMessage(messages.noSearchResults, { query: searchString });
  }

  return intl.formatMessage(messages.searchResults, { query: searchString });
};
