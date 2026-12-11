import { camelCaseObject, getAppConfig, getAuthenticatedHttpClient } from '@openedx/frontend-base';

import { DEFAULT_PAGE_SIZE, DEFAULT_PAGE_INDEX } from './constants';
import { getCatalogSearchUrl } from './urls';
import { addFiltersToFormData } from './utils';

import type { CatalogSearchParams, CatalogSearchResponse } from './types';
import { appId } from '@src/constants';

/**
 * Coerces a pagination value into an integer the search API can parse.
 */
const toPaginationValue = (value: unknown, fallback: number, minimum: number): number => {
  if (typeof value === 'number' && Number.isInteger(value) && value >= minimum) {
    return value;
  }

  return fallback;
};

/**
 * Normalizes a catalog search response to camelCase, except the dynamic keys
 * under aggregation `terms` and `labels` maps. Those keys are backend slugs
 * (for example `professional-certificate`) and their display labels, which are
 * sent back verbatim as filter values, so camelCasing them would break
 * filtering and the labels lookup.
 */
const normalizeCatalogSearchResponse = (data: any): CatalogSearchResponse => {
  const { aggs, ...rest } = data;
  const normalized = camelCaseObject(rest);

  if (aggs) {
    normalized.aggs = Object.fromEntries(
      Object.entries(aggs as Record<string, any>).map(([facetName, facet]) => [
        facetName,
        {
          ...camelCaseObject(facet),
          terms: facet.terms,
          ...(facet.labels ? { labels: facet.labels } : {}),
        },
      ]),
    );
  }

  if (normalized.results) {
    // The legacy engine returns `_doc` for courses. Normalize the type so
    // callers can check `type === 'course'` instead of `!== 'pathway'`.
    normalized.results = normalized.results.map((result: { type?: string }) => ({
      ...result,
      type: result.type === 'pathway' ? 'pathway' : 'course',
    }));
  }

  return normalized;
};

/**
 * Fetches catalog search data from the API.
 */
export const fetchCatalogSearch = async (
  params: CatalogSearchParams,
): Promise<CatalogSearchResponse> => {
  const {
    filters = {},
    searchString = '',
  } = params;

  const pageSize = toPaginationValue(params.pageSize, DEFAULT_PAGE_SIZE, 1);
  const pageIndex = toPaginationValue(params.pageIndex, DEFAULT_PAGE_INDEX, 0);
  // Only respect sorting by start date if there is no search string.
  // With a search string, it should be sorted by relevance instead.
  const sortByStartDate: boolean = !searchString && getAppConfig(appId).ENABLE_COURSE_SORTING_BY_START_DATE === true;

  const formData = new FormData();

  formData.append('page_size', String(pageSize));
  formData.append('page_index', String(pageIndex));
  formData.append('enable_course_sorting_by_start_date', String(sortByStartDate));

  if (searchString) {
    formData.append('search_string', searchString);
  }

  addFiltersToFormData(formData, filters);

  const { data } = await getAuthenticatedHttpClient()
    .post(getCatalogSearchUrl(), formData);

  return normalizeCatalogSearchResponse(data);
};
