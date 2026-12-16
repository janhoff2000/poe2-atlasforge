import type { AllHTMLAttributes, ElementType, ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";

// layout-kit v0.1.1 · https://github.com/janhoff2000/layout-kit
// All text goes through Text. Variant names follow Apple's text styles; the sizes
// live in the type-* utilities of the layout-kit tokens (your main CSS file).

export type TextVariant =
  | "display"
  | "largeTitle"
  | "title1"
  | "title2"
  | "title3"
  | "headline"
  | "body"
  | "callout"
  | "subheadline"
  | "footnote"
  | "caption1"
  | "caption2";

export type TextElement =
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "h5"
  | "h6"
  | "p"
  | "span"
  | "label"
  | "strong"
  | "em";
export type TextWeight = "regular" | "medium" | "semibold" | "bold";
export type TextTone = "primary" | "secondary" | "tertiary" | "accent";
export type TextAlign = "start" | "center" | "end";
export type TextLines = 1 | 2 | 3 | 4;

const variantClasses: Record<TextVariant, string> = {
  display: "type-display",
  largeTitle: "type-large-title",
  title1: "type-title-1",
  title2: "type-title-2",
  title3: "type-title-3",
  headline: "type-headline",
  body: "type-body",
  callout: "type-callout",
  subheadline: "type-subheadline",
  footnote: "type-footnote",
  caption1: "type-caption-1",
  caption2: "type-caption-2",
};

const defaultElement: Record<TextVariant, TextElement> = {
  display: "h1",
  largeTitle: "h1",
  title1: "h2",
  title2: "h3",
  title3: "h4",
  headline: "p",
  body: "p",
  callout: "p",
  subheadline: "p",
  footnote: "p",
  caption1: "span",
  caption2: "span",
};

const weightClasses: Record<TextWeight, string> = {
  regular: "font-normal",
  medium: "font-medium",
  semibold: "font-semibold",
  bold: "font-bold",
};

const toneClasses: Record<TextTone, string> = {
  primary: "text-foreground",
  secondary: "text-muted-foreground",
  tertiary: "text-muted-foreground/70",
  accent: "text-primary",
};

const alignClasses: Record<TextAlign, string> = {
  start: "text-start",
  center: "text-center",
  end: "text-end",
};

const linesClasses: Record<TextLines, string> = {
  1: "line-clamp-1",
  2: "line-clamp-2",
  3: "line-clamp-3",
  4: "line-clamp-4",
};

type TextOwnProps = {
  /** The look, by role. Default `body`. */
  variant?: TextVariant;
  /** The element, for meaning. Defaults from the variant; set it when the heading level differs from the look. */
  as?: TextElement;
  /** Overrides the variant's weight, like `.fontWeight()`. */
  weight?: TextWeight;
  /** Color by importance, like `.foregroundStyle(.secondary)`. Unset: inherits the color of its surface. */
  tone?: TextTone;
  align?: TextAlign;
  /** Truncates after this many lines with an ellipsis, like `.lineLimit()`. */
  lines?: TextLines;
  /** Visual classes only. Prefer `tone` for color. */
  className?: string;
  children?: ReactNode;
  ref?: Ref<HTMLElement>;
};

export type TextProps = TextOwnProps & Omit<AllHTMLAttributes<HTMLElement>, keyof TextOwnProps>;

export function Text({
  variant = "body",
  as,
  weight,
  tone,
  align,
  lines,
  className,
  ...rest
}: TextProps) {
  // Loosely typed on purpose: `ref` is typed for HTMLElement, which every TextElement is.
  const Element = (as ?? defaultElement[variant]) as ElementType;
  return (
    <Element
      className={cn(
        variantClasses[variant],
        weight && weightClasses[weight],
        tone && toneClasses[tone],
        align && alignClasses[align],
        lines && linesClasses[lines],
        className,
      )}
      {...rest}
    />
  );
}
