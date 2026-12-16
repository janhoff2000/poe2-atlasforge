import type { AllHTMLAttributes, ElementType, ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";
import {
  alignClasses,
  axisClasses,
  breakpoints,
  columnsClasses,
  gapClasses,
  justifyClasses,
  paddingClasses,
  paddingXClasses,
  paddingYClasses,
  type spaces,
} from "@/lib/layout-classes";

// layout-kit v0.1.1 · https://github.com/janhoff2000/layout-kit
// SwiftUI-style layout primitives. Feature code builds layout only from these;
// raw layout classes and box elements are lint errors outside components/ui.

// ---------------------------------------------------------------------------
// Shared types

export type Space = (typeof spaces)[number];
export type Breakpoint = Exclude<(typeof breakpoints)[number], "base">;
/** A single value, or one value per breakpoint (mobile first: each applies from its breakpoint up). */
export type Responsive<T> = T | ({ base?: T } & Partial<Record<Breakpoint, T>>);

export type Axis = "vertical" | "horizontal";
export type Align = "start" | "center" | "end" | "stretch" | "baseline";
export type Justify = "start" | "center" | "end" | "between";

/** Elements a layout box may render as. Pick the one that matches the content's meaning. */
export type BoxElement =
  | "div"
  | "section"
  | "header"
  | "footer"
  | "main"
  | "nav"
  | "aside"
  | "article"
  | "ul"
  | "ol"
  | "li"
  | "form"
  | "label";

type BoxOwnProps = {
  /** The HTML element. Default `div`. Use `ul`/`ol` for lists, `nav`, `main`, `header` for page regions. */
  as?: BoxElement;
  /** Inner space of a surface (card, section, page edge). Never use it to push siblings apart. */
  padding?: Space;
  paddingX?: Space;
  paddingY?: Space;
  /** Takes the remaining space on the parent's main axis, like `.frame(maxWidth: .infinity)`. */
  fill?: boolean;
  /** Hidden below this breakpoint. */
  hideBelow?: Breakpoint;
  /** Hidden from this breakpoint up. */
  hideAbove?: Breakpoint;
  /** Visual classes only: colors, borders, radius, shadows, transitions. */
  className?: string;
  children?: ReactNode;
  ref?: Ref<HTMLElement>;
};

type NativeProps = Omit<
  AllHTMLAttributes<HTMLElement>,
  keyof BoxOwnProps | "wrap" | "align" | "axis"
>;

export type BoxProps = BoxOwnProps & NativeProps;

// ---------------------------------------------------------------------------
// Helpers

type Table<V extends string> = Record<(typeof breakpoints)[number], Record<V, string>>;

function responsive<V extends string>(table: Table<V>, value: Responsive<V> | undefined): string[] {
  if (value === undefined) return [];
  if (typeof value === "string") return [table.base[value]];
  const perBreakpoint = value as Partial<Record<(typeof breakpoints)[number], V>>;
  return breakpoints.flatMap((bp) => {
    const v = perBreakpoint[bp];
    return v === undefined ? [] : [table[bp][v]];
  });
}

const hideBelowClasses: Record<Breakpoint, string> = {
  sm: "max-sm:hidden",
  md: "max-md:hidden",
  lg: "max-lg:hidden",
  xl: "max-xl:hidden",
};

const hideAboveClasses: Record<Breakpoint, string> = {
  sm: "sm:hidden",
  md: "md:hidden",
  lg: "lg:hidden",
  xl: "xl:hidden",
};

function boxClasses({
  padding,
  paddingX,
  paddingY,
  fill,
  hideBelow,
  hideAbove,
}: { [K in keyof BoxOwnProps]: BoxOwnProps[K] | undefined }) {
  return [
    padding && paddingClasses[padding],
    paddingX && paddingXClasses[paddingX],
    paddingY && paddingYClasses[paddingY],
    fill && "min-w-0 flex-1",
    hideBelow && hideBelowClasses[hideBelow],
    hideAbove && hideAboveClasses[hideAbove],
  ];
}

function Box({
  as = "div",
  padding,
  paddingX,
  paddingY,
  fill,
  hideBelow,
  hideAbove,
  className,
  layout,
  ...rest
}: BoxProps & { layout: (string | false | undefined)[] }) {
  // Loosely typed on purpose: `ref` is typed for HTMLElement, which every BoxElement is.
  const Element = as as ElementType;
  return (
    <Element
      className={cn(
        layout,
        boxClasses({ padding, paddingX, paddingY, fill, hideBelow, hideAbove }),
        className,
      )}
      {...rest}
    />
  );
}

// ---------------------------------------------------------------------------
// VStack, HStack, Stack

type StackOwnProps = {
  /** Space between children. Default `none`: always write it out. */
  gap?: Responsive<Space>;
  /** Cross axis. */
  align?: Align;
  /** Main axis. `between` spreads the children to both ends. */
  justify?: Justify;
};

export type VStackProps = BoxProps & StackOwnProps;

/** Children top to bottom, at every screen size. Children stretch to full width unless `align` says otherwise. */
export function VStack({
  gap = "none",
  align = "stretch",
  justify = "start",
  ...rest
}: VStackProps) {
  return (
    <Box
      layout={[
        "flex flex-col",
        ...responsive(gapClasses, gap),
        alignClasses.base[align],
        justifyClasses.base[justify],
      ]}
      {...rest}
    />
  );
}

export type HStackProps = BoxProps &
  StackOwnProps & {
    /** Items flow onto new lines when they run out of room. */
    wrap?: boolean;
  };

/** Children left to right, at every screen size. Children are centered vertically unless `align` says otherwise. */
export function HStack({
  gap = "none",
  align = "center",
  justify = "start",
  wrap,
  ...rest
}: HStackProps) {
  return (
    <Box
      layout={[
        "flex flex-row",
        ...responsive(gapClasses, gap),
        alignClasses.base[align],
        justifyClasses.base[justify],
        wrap && "flex-wrap",
      ]}
      {...rest}
    />
  );
}

export type StackProps = BoxProps & {
  /** Direction per breakpoint, e.g. `{ base: 'vertical', md: 'horizontal' }`. */
  axis: Responsive<Axis>;
  gap?: Responsive<Space>;
  align?: Responsive<Align>;
  justify?: Responsive<Justify>;
  wrap?: boolean;
};

/**
 * A stack whose direction changes with screen size. Use `VStack` or `HStack` when the
 * direction never changes; seeing `Stack` should always mean "this one is responsive".
 */
export function Stack({
  axis,
  gap = "none",
  align = "stretch",
  justify = "start",
  wrap,
  ...rest
}: StackProps) {
  return (
    <Box
      layout={[
        "flex",
        ...responsive(axisClasses, axis),
        ...responsive(gapClasses, gap),
        ...responsive(alignClasses, align),
        ...responsive(justifyClasses, justify),
        wrap && "flex-wrap",
      ]}
      {...rest}
    />
  );
}

// ---------------------------------------------------------------------------
// ZStack

export type ZAlign =
  | "top-start"
  | "top"
  | "top-end"
  | "start"
  | "center"
  | "end"
  | "bottom-start"
  | "bottom"
  | "bottom-end";

const zAlignClasses: Record<ZAlign, string> = {
  "top-start": "items-start justify-items-start",
  top: "items-start justify-items-center",
  "top-end": "items-start justify-items-end",
  start: "items-center justify-items-start",
  center: "items-center justify-items-center",
  end: "items-center justify-items-end",
  "bottom-start": "items-end justify-items-start",
  bottom: "items-end justify-items-center",
  "bottom-end": "items-end justify-items-end",
};

const layerAlignClasses: Record<ZAlign | "fill", string> = {
  "top-start": "self-start justify-self-start",
  top: "self-start justify-self-center",
  "top-end": "self-start justify-self-end",
  start: "self-center justify-self-start",
  center: "self-center justify-self-center",
  end: "self-center justify-self-end",
  "bottom-start": "self-end justify-self-start",
  bottom: "self-end justify-self-center",
  "bottom-end": "self-end justify-self-end",
  fill: "self-stretch justify-self-stretch",
};

export type ZStackProps = BoxProps & {
  /** Where the layers sit. Default `center`, as in SwiftUI. */
  align?: ZAlign;
};

/**
 * Layers its children on top of each other, later children in front. Sizes itself to the
 * largest child, like SwiftUI's ZStack. Use `ZStack.Layer` to place one layer differently.
 */
export function ZStack({ align = "center", ...rest }: ZStackProps) {
  return <Box layout={["grid *:[grid-area:1/1]", zAlignClasses[align]]} {...rest} />;
}

export type ZStackLayerProps = BoxProps & {
  /** Overrides the ZStack's alignment for this layer. `fill` covers the whole ZStack, for backgrounds. */
  align?: ZAlign | "fill";
};

/** One layer of a ZStack with its own alignment, like a badge in a corner or a full-size background. */
function ZStackLayer({ align = "center", ...rest }: ZStackLayerProps) {
  return <Box layout={[layerAlignClasses[align]]} {...rest} />;
}

// A plain function with Layer attached, so React Fast Refresh sees the file as components only.
ZStack.Layer = ZStackLayer;

// ---------------------------------------------------------------------------
// Spacer

/**
 * Flexible space that pushes groups apart inside a stack. Last choice: prefer `justify` on
 * the parent or `fill` on a child. Use it only to split items into groups.
 */
export function Spacer() {
  return <div aria-hidden="true" className="flex-1" />;
}

// ---------------------------------------------------------------------------
// Grid

export type Columns = 1 | 2 | 3 | 4 | 5 | 6;
export type MinItemWidth = "xs" | "sm" | "md" | "lg" | "xl";

const minItemWidthClasses: Record<MinItemWidth, string> = {
  xs: "grid-cols-[repeat(auto-fill,minmax(min(100%,160px),1fr))]",
  sm: "grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))]",
  md: "grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))]",
  lg: "grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))]",
  xl: "grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))]",
};

type ColumnsKey = `${Columns}`;

export type GridProps = BoxProps & {
  gap?: Responsive<Space>;
  /** Cross-axis alignment of items inside their cells. Default `stretch`. */
  align?: Align;
} & (
    | {
        /** Fixed column count, optionally per breakpoint. */
        columns: Responsive<Columns>;
        minItemWidth?: never;
      }
    | {
        /** Fits as many columns as there is room for: 160, 200, 240, 280 or 320 px minimum. */
        minItemWidth: MinItemWidth;
        columns?: never;
      }
  );

function toColumnsKey(value: Responsive<Columns>): Responsive<ColumnsKey> {
  if (typeof value === "number") return `${value}`;
  return Object.fromEntries(
    Object.entries(value).map(([bp, v]) => [bp, `${v}`]),
  ) as Responsive<ColumnsKey>;
}

/** Two-dimensional layout: card grids, galleries, forms with aligned columns. */
export function Grid({
  gap = "none",
  align = "stretch",
  columns,
  minItemWidth,
  ...rest
}: GridProps) {
  return (
    <Box
      layout={[
        "grid",
        ...(columns !== undefined ? responsive(columnsClasses, toColumnsKey(columns)) : []),
        minItemWidth && minItemWidthClasses[minItemWidth],
        ...responsive(gapClasses, gap),
        alignClasses.base[align],
      ]}
      {...rest}
    />
  );
}
