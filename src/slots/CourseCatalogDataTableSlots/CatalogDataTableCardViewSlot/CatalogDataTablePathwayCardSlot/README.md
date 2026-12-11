# Catalog Data Table Pathway Card Slot

### Slot ID: `org.openedx.frontend.slot.catalog.catalogDataTablePathwayCard.v1`

### Slot Props

* `pathwayId: string` — the pathway's unique identifier.
* `name: string` — the pathway's display name.
* `org: string` — the organization offering the pathway.
* `itemCount: number` — how many items the pathway contains.
* `imageUrl?: string` — URL of the pathway image.
* `startDate?: string` — the pathway's start date in ISO format.
* `advertisedStart?: string` — the pathway's advertised start date.
* `category: string` — the pathway's category slug.
* `categoryLabel: string` — the pathway's category label, shown as a badge when set.
* `categoryBackgroundColor: string` — CSS color for the badge background.
* `categoryTextColor: string` — CSS color for the badge text.

## Description

This slot is used to replace/modify/hide an entire Course catalog page data table pathway card.

The data table card view renders its own skeletons while loading, so this slot only mounts for loaded results.

## Examples

### Default content

![Course catalog page data table pathway card slot with default content](./images/screenshot_default.png)

### Wrapped with a red border (custom layout)

![Pathway card wrapped in a dashed red border](./images/screenshot_custom_wrap.png)

To keep the default content but wrap it in extra markup, replace the slot's **layout**.

```diff
-import { EnvironmentTypes, SiteConfig, ... } from '@openedx/frontend-base';
+import { EnvironmentTypes, LayoutOperationTypes, SiteConfig, useWidgets, ... } from '@openedx/frontend-base';

 import { catalogApp } from './src';

 import '@openedx/frontend-base/shell/style';

+const BorderedLayout = () => {
+  const widgets = useWidgets();
+  return (
+    <div className="d-flex flex-column flex-fill" style={{ border: 'thick dashed red' }}>
+      {widgets}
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
+          slotId: 'org.openedx.frontend.slot.catalog.catalogDataTablePathwayCard.v1',
+          op: LayoutOperationTypes.REPLACE,
+          component: BorderedLayout,
+        },
+      ],
     },
   ],
 };
```

### Replaced with a simple custom component

![🛤️ in Course catalog page data table pathway card slot](./images/screenshot_custom_simple.png)

Add the following to your site config to replace the data table pathway card entirely (in this case with a large "🛤️" `div`).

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
+          slotId: 'org.openedx.frontend.slot.catalog.catalogDataTablePathwayCard.v1',
+          id: 'customDataTablePathwayCard',
+          op: WidgetOperationTypes.REPLACE,
+          relatedId: 'defaultContent',
+          element: <div className="d-flex align-items-center justify-content-center flex-fill pb-4 display-4">🛤️</div>,
+        },
+      ],
     },
   ],
 };
```

### Replaced with a custom component using the slot's props

![Custom card in Course catalog page data table pathway card slot](./images/screenshot_custom_with_props.png)

Add the following to your site config to replace the data table pathway card with a custom card that uses the slot's props. The link resolves the same `org.openedx.frontend.role.pathwayDetail` role as the default card, so it follows the registered route and base path and renders without a link until the pathway detail page registers that role.

```diff
-import { EnvironmentTypes, SiteConfig, ... } from '@openedx/frontend-base';
+import { EnvironmentTypes, resolveRouteByRole, SiteConfig, useIntl, WidgetOperationTypes, ... } from '@openedx/frontend-base';

-import { catalogApp } from './src';
+import { catalogApp, type CatalogDataTablePathwayCardSlotProps } from './src';

+import { Card, Badge } from '@openedx/paragon';
+import { Link } from 'react-router-dom';
+
 import '@openedx/frontend-base/shell/style';

+const customPathwayCard = ({
+  pathwayId,
+  name,
+  org,
+  itemCount,
+  startDate,
+  advertisedStart,
+}: CatalogDataTablePathwayCardSlotProps) => {
+  const intl = useIntl();
+
+  const pathwayUrl = resolveRouteByRole('org.openedx.frontend.role.pathwayDetail', { pathwayId })?.url;
+  const startLabel = advertisedStart || (startDate ? intl.formatDate(new Date(startDate), { month: 'short', day: 'numeric', year: 'numeric' }) : '');
+
+  return (
+    <Card as={pathwayUrl ? Link : 'div'} to={pathwayUrl} isClickable={Boolean(pathwayUrl)}>
+      <Card.Header
+        title={name}
+        subtitle={<Badge>{org}</Badge>}
+      />
+      <Card.Section>
+        <p className="text-muted small">{itemCount} courses</p>
+      </Card.Section>
+      <Card.Footer textElement={startLabel && `Starts: ${startLabel}`} />
+    </Card>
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
+          slotId: 'org.openedx.frontend.slot.catalog.catalogDataTablePathwayCard.v1',
+          id: 'customDataTablePathwayCard',
+          op: WidgetOperationTypes.REPLACE,
+          relatedId: 'defaultContent',
+          component: customPathwayCard,
+        },
+      ],
     },
   ],
 };
```
