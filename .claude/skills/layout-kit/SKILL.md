---
name: layout-kit
description: How to build React UI with layout-kit (VStack, HStack, Stack, ZStack, Spacer, Grid, Text) in projects that have it installed. Use whenever writing, editing or reviewing JSX layout or text in a project with src/components/ui/layout.tsx, or when lint reports layout-kit errors.
---

# layout-kit

Layout and typography in feature code come only from layout-kit components and their props. Raw layout classes (`flex`, `gap-4`, `p-6`, `mt-2`, `text-sm`, `absolute` …) and raw box or text elements (`div`, `section`, `p`, `span`, `h1` …) are lint errors. The goal: a reviewer reads structure from component names and props, never from class strings.

Imports:

```tsx
import { VStack, HStack, Stack, ZStack, Spacer, Grid } from '@/components/ui/layout'
import { Text } from '@/components/ui/text'
```

`src/components/ui/**` (shadcn and the kit itself) is exempt from the rules. Everything else is feature code.

## 1. Pick the component

| Need | Component |
| --- | --- |
| Children top to bottom, at every screen size | `VStack` |
| Children left to right, at every screen size | `HStack` |
| Direction changes with screen size | `Stack` with `axis` |
| Layers on top of each other (badge on avatar, text over image) | `ZStack` |
| Rows and columns, card grids | `Grid` |
| Any text | `Text` |
| Push groups apart inside a stack | `Spacer` (last choice, see 4) |

Only use `Stack` when the direction really changes. A reviewer reads `Stack` as "this one is responsive".

## 2. Meaning: always set `as`

A stack renders a `div` unless `as` says otherwise. Lint cannot check meaning, so this is your job:

- Lists: `<VStack as="ul">` / `as="ol"`, items as `<li>` (no className) or a stack with `as="li"`.
- Page regions: `as="main"`, `as="header"`, `as="footer"`, `as="nav"`, `as="aside"`, `as="section"`, `as="article"`.
- Headings: `Text` picks a default element per variant (`largeTitle` → h1, `title1` → h2, `title2` → h3, `title3` → h4). When the level differs from the look, set both: `<Text variant="title2" as="h1">`. One h1 per page; never skip levels.

```tsx
// Wrong: a list that screen readers cannot recognize
<VStack gap="sm">{items.map((i) => <Row key={i.id} item={i} />)}</VStack>

// Right
<VStack as="ul" gap="sm">{items.map((i) => <li key={i.id}><Row item={i} /></li>)}</VStack>
```

## 3. Spacing: the parent owns all space

| Need | Tool |
| --- | --- |
| Space between siblings | The parent's `gap` |
| Different space between groups | Nested stacks, each with its own `gap` |
| Push items apart | `justify="between"`, or `Spacer` between groups |
| One child takes the free space | `fill` on that child |
| Inner space of a surface (card, section, page edge) | `padding`, `paddingX`, `paddingY` |
| Margin | Does not exist |

Scale for `gap` and padding: `none` 0 · `xs` 4px · `sm` 8px · `md` 16px · `lg` 24px · `xl` 32px · `2xl` 48px.

- `gap` defaults to `none`. Always write it out.
- Different spacing means a different group. Never reach for margin; nest a stack.
- Padding belongs on surfaces: something with a background, border or page edge. A padded stack with no visible surface is a margin in disguise.

```tsx
// Wrong: margin makes the larger gap before the list
<VStack gap="sm">
  <Text variant="title2">Projects</Text>
  <Text>Apps I built.</Text>
  <ProjectList className="mt-8" />
</VStack>

// Right: the heading group is its own stack
<VStack gap="xl">
  <VStack gap="sm">
    <Text variant="title2">Projects</Text>
    <Text>Apps I built.</Text>
  </VStack>
  <ProjectList />
</VStack>
```

## 4. Spacer is the last choice

As in good SwiftUI code, in this order:

1. Space between every item → `justify="between"` on the parent.
2. One child should take the free space → `fill` on that child (the `.frame(maxWidth: .infinity)` case).
3. Items split into groups (title left, actions right) → `Spacer` between the groups.

```tsx
// Wrong: Spacer just to push one child to the end
<HStack><Spacer /><Button>Save</Button></HStack>

// Right
<HStack justify="end"><Button>Save</Button></HStack>

// Right: Spacer separates two groups
<HStack gap="sm">
  <Text variant="headline">Recipes</Text>
  <Spacer />
  <Button variant="ghost">Filter</Button>
  <Button>Add</Button>
</HStack>
```

Defaults: `VStack` stretches children to full width (`align="stretch"`); `HStack` centers them vertically (`align="center"`).

## 5. Typography

Pick the variant by role, never by size:

| Variant | Use |
| --- | --- |
| `display` | Hero headline only |
| `largeTitle` | Page title |
| `title1` / `title2` / `title3` | Section / subsection / card title |
| `headline` | Emphasized line, list item title |
| `body` (default) | Running text |
| `callout` | Supporting text beside body |
| `subheadline` | Secondary lines, metadata |
| `footnote` | Notes, legal text |
| `caption1` / `caption2` | Labels, captions, smallest labels |

- Without `tone`, text inherits the color of its surface (right inside buttons, tooltips, colored banners). Secondary text: `tone="secondary"` (or `tertiary`), not a gray color class. Highlights: `tone="accent"`. `tone="primary"` forces the main foreground color.
- `weight` overrides the variant's weight; use it rarely.
- `lines={2}` truncates with an ellipsis. `align="center"` centers.
- Inline markup inside a `Text`: `<strong>`, `<em>`, `<code>`, `<br>`, `<time>`. These are only allowed inside `Text`. Links (`<a>`) are allowed anywhere.

## 6. Responsive

Breakpoint objects are mobile first; each value applies from its breakpoint up (`base`, `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px).

```tsx
<Stack axis={{ base: 'vertical', md: 'horizontal' }} gap={{ base: 'md', md: 'xl' }} align={{ base: 'start', md: 'center' }}>
```

- `Stack` takes breakpoint objects for `axis`, `gap`, `align`, `justify`. `VStack`/`HStack` only for `gap`. `Grid` for `columns` and `gap`.
- `Grid minItemWidth="sm"` fits as many columns as there is room for, with no breakpoints at all. Prefer it for card grids.
- Show or hide with `hideBelow="md"` / `hideAbove="md"`, never `hidden md:block`.

## 7. Classes that stay allowed

`className` on kit components and shadcn components is for visuals only: colors (`bg-*`, `text-{color}`, `border-{color}`), borders, `rounded-*`, `shadow-*`, `ring-*`, `opacity-*`, `overflow-*`, `object-*`, `aspect-*`, `cursor-*`, transitions, animations, and sizing (`w-*`, `h-*`, `size-*`, `min-*`, `max-*`) for media and fixed-size elements.

The only allowed layout classes are `flex-1` and `shrink-0`, for shadcn components inside a stack (an `Input` that should fill a row, an icon that must not shrink).

## 8. Exceptions

Only after checking that no prop or component covers the case. Always with a reason after `--`:

```tsx
{/* oxlint-disable-next-line layout-kit/no-layout-classes -- photo bleeds to the card edge */}
<img className="-mx-6 max-w-none" src={src} alt="" />
```

A disable comment without a reason is itself a lint error, and so is one that no longer suppresses anything.

## 9. Before you finish

Run the project's linter (`npx oxlint` or the project's lint script) and fix every layout-kit error with components and props. Never add a disable comment just to make lint pass.
