# Catalog Data Table Card View Slot

### Slot ID: `org.openedx.frontend.slot.catalog.catalogDataTableCardView.v1`

> **Deprecated id:** `org.openedx.frontend.slot.catalog.courseCatalogDataTableCardView.v1` is still rendered for compatibility. It still receives a course-only `CourseListSearchResponse`. New code should use the id above.

> **Previous documentation:** [README.courseCatalogDataTableCardView.v1.md](./README.courseCatalogDataTableCardView.v1.md).

### Slot Props

* `displayData?: CatalogSearchResponse` — the catalog search response, which can mix course and pathway results (results, total count, aggregations, and other metadata).

## Description

This slot is used to replace/modify/hide the entire Catalog page data table card view section.

Each result is dispatched to the card slot for its type: pathway results go to [`catalogDataTablePathwayCard`](./CatalogDataTablePathwayCardSlot/) and everything else to [`catalogDataTableCourseCard`](./CatalogDataTableCourseCardSlot/).

## Examples

### Default content

![Course catalog page data table card view slot with default content](./images/screenshot_default.png)

### Wrapped with a red border (custom layout)

![Card view wrapped in a dashed red border](./images/screenshot_custom_wrap.png)

To keep the default content but wrap it in extra markup, replace the slot's **layout**.

```diff
-import { EnvironmentTypes, SiteConfig, ... } from '@openedx/frontend-base';
+import { EnvironmentTypes, LayoutOperationTypes, SiteConfig, useWidgets, ... } from '@openedx/frontend-base';

 import { catalogApp } from './src';

 import '@openedx/frontend-base/shell/style';

+const BorderedLayout = () => {
+  const widgets = useWidgets();
+  return <div style={{ border: 'thick dashed red' }}>{widgets}</div>;
+};
+
 const siteConfig: SiteConfig = {
   // ...
   apps: [
     // ...
     {
       ...catalogApp,
+      slots: [
+        {
+          slotId: 'org.openedx.frontend.slot.catalog.catalogDataTableCardView.v1',
+          op: LayoutOperationTypes.REPLACE,
+          component: BorderedLayout,
+        },
+      ],
     },
   ],
 };
```

### Replaced with a simple custom component

![📇 in Course catalog page data table card view slot](./images/screenshot_custom_simple.png)

Add the following to your site config to replace the card view entirely (in this case with a centered "📇" `h1` tag).

```diff
-import { EnvironmentTypes, SiteConfig, ... } from '@openedx/frontend-base';
+import { EnvironmentTypes, WidgetOperationTypes, SiteConfig, ... } from '@openedx/frontend-base';

 const siteConfig: SiteConfig = {
   // ...
   apps: [
     // ...
     {
       ...catalogApp,
+      slots: [
+        {
+          slotId: 'org.openedx.frontend.slot.catalog.catalogDataTableCardView.v1',
+          id: 'customCatalogDataTableCardView',
+          op: WidgetOperationTypes.REPLACE,
+          relatedId: 'defaultContent',
+          element: <h1 style={{ textAlign: 'center' }}>📇</h1>,
+        },
+      ],
     },
   ],
 };
```

### Replaced with a custom component using the slot's `displayData` prop

![Custom 2-column grid layout reading displayData](./images/screenshot_custom_with_props.png)

Add the following to your site config to replace the card view with a custom 2-column grid that maps over `displayData.results` and renders each result through the default result card, which sends it to the course or pathway card slot.

```diff
-import { EnvironmentTypes, SiteConfig, ... } from '@openedx/frontend-base';
+import { EnvironmentTypes, WidgetOperationTypes, SiteConfig, ... } from '@openedx/frontend-base';

-import { catalogApp } from './src';
+import { catalogApp, type CatalogDataTableCardViewSlotProps } from './src';

+import { CatalogDataTableResultCard } from '@src/slots/CourseCatalogDataTableSlots/CatalogDataTableCardViewSlot';
+
 import '@openedx/frontend-base/shell/style';

+const customCardView = ({ displayData }: CatalogDataTableCardViewSlotProps) => {
+  if (!displayData?.results) { return null; }
+  return (
+    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '2rem' }}>
+      {displayData.results.map((result) => (
+        <CatalogDataTableResultCard
+          key={result.id}
+          original={result}
+        />
+      ))}
+    </div>
+  );
+};
+
 const siteConfig: SiteConfig = {
   // ...
   apps: [
     // ...
     {
       ...catalogApp,
+      slots: [
+        {
+          slotId: 'org.openedx.frontend.slot.catalog.catalogDataTableCardView.v1',
+          id: 'customCatalogDataTableCardView',
+          op: WidgetOperationTypes.REPLACE,
+          relatedId: 'defaultContent',
+          component: customCardView,
+        },
+      ],
     },
   ],
 };
```
