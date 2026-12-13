export const breakpoints = ["base","sm","md","lg","xl"] as const
export const spaces = ["none","xs","sm","md","lg","xl","2xl"] as const

export const gapClasses = {
  "base": {
    "none": "gap-0",
    "xs": "gap-(--lk-space-xs)",
    "sm": "gap-(--lk-space-sm)",
    "md": "gap-(--lk-space-md)",
    "lg": "gap-(--lk-space-lg)",
    "xl": "gap-(--lk-space-xl)",
    "2xl": "gap-(--lk-space-2xl)"
  },
  "sm": {
    "none": "sm:gap-0",
    "xs": "sm:gap-(--lk-space-xs)",
    "sm": "sm:gap-(--lk-space-sm)",
    "md": "sm:gap-(--lk-space-md)",
    "lg": "sm:gap-(--lk-space-lg)",
    "xl": "sm:gap-(--lk-space-xl)",
    "2xl": "sm:gap-(--lk-space-2xl)"
  },
  "md": {
    "none": "md:gap-0",
    "xs": "md:gap-(--lk-space-xs)",
    "sm": "md:gap-(--lk-space-sm)",
    "md": "md:gap-(--lk-space-md)",
    "lg": "md:gap-(--lk-space-lg)",
    "xl": "md:gap-(--lk-space-xl)",
    "2xl": "md:gap-(--lk-space-2xl)"
  },
  "lg": {
    "none": "lg:gap-0",
    "xs": "lg:gap-(--lk-space-xs)",
    "sm": "lg:gap-(--lk-space-sm)",
    "md": "lg:gap-(--lk-space-md)",
    "lg": "lg:gap-(--lk-space-lg)",
    "xl": "lg:gap-(--lk-space-xl)",
    "2xl": "lg:gap-(--lk-space-2xl)"
  },
  "xl": {
    "none": "xl:gap-0",
    "xs": "xl:gap-(--lk-space-xs)",
    "sm": "xl:gap-(--lk-space-sm)",
    "md": "xl:gap-(--lk-space-md)",
    "lg": "xl:gap-(--lk-space-lg)",
    "xl": "xl:gap-(--lk-space-xl)",
    "2xl": "xl:gap-(--lk-space-2xl)"
  }
} as const

export const axisClasses = {
  "base": {
    "vertical": "flex-col",
    "horizontal": "flex-row"
  },
  "sm": {
    "vertical": "sm:flex-col",
    "horizontal": "sm:flex-row"
  },
  "md": {
    "vertical": "md:flex-col",
    "horizontal": "md:flex-row"
  },
  "lg": {
    "vertical": "lg:flex-col",
    "horizontal": "lg:flex-row"
  },
  "xl": {
    "vertical": "xl:flex-col",
    "horizontal": "xl:flex-row"
  }
} as const

export const alignClasses = {
  "base": {
    "start": "items-start",
    "center": "items-center",
    "end": "items-end",
    "stretch": "items-stretch",
    "baseline": "items-baseline"
  },
  "sm": {
    "start": "sm:items-start",
    "center": "sm:items-center",
    "end": "sm:items-end",
    "stretch": "sm:items-stretch",
    "baseline": "sm:items-baseline"
  },
  "md": {
    "start": "md:items-start",
    "center": "md:items-center",
    "end": "md:items-end",
    "stretch": "md:items-stretch",
    "baseline": "md:items-baseline"
  },
  "lg": {
    "start": "lg:items-start",
    "center": "lg:items-center",
    "end": "lg:items-end",
    "stretch": "lg:items-stretch",
    "baseline": "lg:items-baseline"
  },
  "xl": {
    "start": "xl:items-start",
    "center": "xl:items-center",
    "end": "xl:items-end",
    "stretch": "xl:items-stretch",
    "baseline": "xl:items-baseline"
  }
} as const

export const justifyClasses = {
  "base": {
    "start": "justify-start",
    "center": "justify-center",
    "end": "justify-end",
    "between": "justify-between"
  },
  "sm": {
    "start": "sm:justify-start",
    "center": "sm:justify-center",
    "end": "sm:justify-end",
    "between": "sm:justify-between"
  },
  "md": {
    "start": "md:justify-start",
    "center": "md:justify-center",
    "end": "md:justify-end",
    "between": "md:justify-between"
  },
  "lg": {
    "start": "lg:justify-start",
    "center": "lg:justify-center",
    "end": "lg:justify-end",
    "between": "lg:justify-between"
  },
  "xl": {
    "start": "xl:justify-start",
    "center": "xl:justify-center",
    "end": "xl:justify-end",
    "between": "xl:justify-between"
  }
} as const

export const columnsClasses = {
  "base": {
    "1": "grid-cols-1",
    "2": "grid-cols-2",
    "3": "grid-cols-3",
    "4": "grid-cols-4",
    "5": "grid-cols-5",
    "6": "grid-cols-6"
  },
  "sm": {
    "1": "sm:grid-cols-1",
    "2": "sm:grid-cols-2",
    "3": "sm:grid-cols-3",
    "4": "sm:grid-cols-4",
    "5": "sm:grid-cols-5",
    "6": "sm:grid-cols-6"
  },
  "md": {
    "1": "md:grid-cols-1",
    "2": "md:grid-cols-2",
    "3": "md:grid-cols-3",
    "4": "md:grid-cols-4",
    "5": "md:grid-cols-5",
    "6": "md:grid-cols-6"
  },
  "lg": {
    "1": "lg:grid-cols-1",
    "2": "lg:grid-cols-2",
    "3": "lg:grid-cols-3",
    "4": "lg:grid-cols-4",
    "5": "lg:grid-cols-5",
    "6": "lg:grid-cols-6"
  },
  "xl": {
    "1": "xl:grid-cols-1",
    "2": "xl:grid-cols-2",
    "3": "xl:grid-cols-3",
    "4": "xl:grid-cols-4",
    "5": "xl:grid-cols-5",
    "6": "xl:grid-cols-6"
  }
} as const

export const paddingClasses = {
  "none": "p-0",
  "xs": "p-(--lk-space-xs)",
  "sm": "p-(--lk-space-sm)",
  "md": "p-(--lk-space-md)",
  "lg": "p-(--lk-space-lg)",
  "xl": "p-(--lk-space-xl)",
  "2xl": "p-(--lk-space-2xl)"
} as const

export const paddingXClasses = {
  "none": "px-0",
  "xs": "px-(--lk-space-xs)",
  "sm": "px-(--lk-space-sm)",
  "md": "px-(--lk-space-md)",
  "lg": "px-(--lk-space-lg)",
  "xl": "px-(--lk-space-xl)",
  "2xl": "px-(--lk-space-2xl)"
} as const

export const paddingYClasses = {
  "none": "py-0",
  "xs": "py-(--lk-space-xs)",
  "sm": "py-(--lk-space-sm)",
  "md": "py-(--lk-space-md)",
  "lg": "py-(--lk-space-lg)",
  "xl": "py-(--lk-space-xl)",
  "2xl": "py-(--lk-space-2xl)"
} as const
