// layout-kit v0.1.1 · https://github.com/janhoff2000/layout-kit
// oxlint JS plugin. Enable it in .oxlintrc.json (see the layout-kit README):
//   "jsPlugins": ["./lint/layout-kit-plugin.mjs"]
// Rules:
//   layout-kit/no-raw-elements         boxes and text blocks must be kit components
//   layout-kit/no-layout-classes       layout and typography classes must be props
//   layout-kit/require-disable-reason  every disable comment states why

// ---------------------------------------------------------------------------
// no-raw-elements

/** Raw element → what to use instead. */
const BANNED_ELEMENTS = {
  div: 'a VStack, HStack, Stack, ZStack or Grid',
  section: 'a stack with as="section"',
  header: 'a stack with as="header"',
  footer: 'a stack with as="footer"',
  main: 'a stack with as="main"',
  nav: 'a stack with as="nav"',
  aside: 'a stack with as="aside"',
  article: 'a stack with as="article"',
  ul: '<VStack as="ul">',
  ol: '<VStack as="ol">',
  p: '<Text>',
  span: '<Text as="span">',
  h1: '<Text variant="…" as="h1">',
  h2: '<Text variant="…" as="h2">',
  h3: '<Text variant="…" as="h3">',
  h4: '<Text variant="…" as="h4">',
  h5: '<Text variant="…" as="h5">',
  h6: '<Text variant="…" as="h6">',
}

/** Inline markup that is only allowed inside <Text>. */
const TEXT_ONLY_ELEMENTS = new Set(['strong', 'em', 'code', 'br', 'time'])

const jsxName = (nameNode) => (nameNode && nameNode.type === 'JSXIdentifier' ? nameNode.name : null)

function hasClassName(opening) {
  return opening.attributes.some((a) => a.type === 'JSXAttribute' && jsxName(a.name) === 'className')
}

function isInsideText(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === 'JSXElement' && jsxName(p.openingElement.name) === 'Text') return true
  }
  return false
}

const noRawElements = {
  meta: {
    type: 'problem',
    docs: { description: 'Boxes and text blocks must be layout-kit components, so layout and type are explicit.' },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const name = jsxName(node.name)
        if (!name) return

        if (name in BANNED_ELEMENTS) {
          context.report({
            node,
            message: `Raw <${name}> does layout or typography implicitly. Use ${BANNED_ELEMENTS[name]} instead. (layout-kit)`,
          })
          return
        }
        if (name === 'li' && hasClassName(node)) {
          context.report({
            node,
            message: '<li> is allowed only as a plain semantic wrapper. Remove className, or use a stack with as="li". (layout-kit)',
          })
          return
        }
        if (TEXT_ONLY_ELEMENTS.has(name) && !isInsideText(node)) {
          context.report({
            node,
            message: `<${name}> is inline text markup and belongs inside <Text>. (layout-kit)`,
          })
        }
      },
    }
  },
}

// ---------------------------------------------------------------------------
// no-layout-classes

/** Functions whose string arguments are class lists. */
const CLASS_FUNCTIONS = new Set(['cn', 'clsx', 'classnames', 'cx', 'cva', 'twMerge', 'twJoin'])
const CLASS_ATTRIBUTES = new Set(['className', 'class'])

/** Layout classes that stay allowed: shadcn components inside stacks that cannot take `fill`. */
const ALLOWED = new Set(['flex-1', 'shrink-0'])

const EXACT = {
  flex: 'VStack / HStack / Stack',
  'inline-flex': 'HStack',
  grid: 'Grid',
  'inline-grid': 'Grid',
  grow: 'the fill prop',
  shrink: 'the fill prop',
  contents: 'a stack',
  absolute: 'ZStack',
  relative: 'ZStack',
  fixed: 'ZStack (or the exempt page shell)',
  sticky: 'the exempt page shell',
  hidden: 'hideBelow / hideAbove',
  block: 'hideBelow / hideAbove',
  inline: 'Text',
  'inline-block': 'a stack',
  truncate: 'Text lines={1}',
}

/** Utility prefixes (matched as `prefix` or `prefix-…`) → replacement. */
const PREFIXES = [
  [['flex', 'grow', 'shrink', 'basis', 'order'], 'stacks and the fill prop'],
  [['grid-cols', 'grid-rows', 'grid-flow', 'col', 'row', 'auto-cols', 'auto-rows'], 'Grid'],
  [['justify', 'items', 'self', 'place'], 'the align / justify props'],
  [['gap', 'space-x', 'space-y'], 'the gap prop'],
  [['p', 'px', 'py', 'pt', 'pr', 'pb', 'pl', 'ps', 'pe'], 'the padding props'],
  [['m', 'mx', 'my', 'mt', 'mr', 'mb', 'ml', 'ms', 'me'], 'gap on the parent or nested stacks (margin does not exist)'],
  [['inset', 'inset-x', 'inset-y', 'top', 'right', 'bottom', 'left', 'start', 'end', 'z'], 'ZStack'],
  [['font', 'leading', 'tracking', 'line-clamp', 'type'], 'Text props'],
]

const ALIGN_CONTENT = /^content-(start|center|end|between|around|evenly|baseline|normal|stretch)$/
const TEXT_SIZE = /^text-(xs|sm|base|lg|xl|[2-9]xl)(\/.*)?$/
const TEXT_ALIGN = /^text-(left|center|right|justify|start|end)$/
const TEXT_ARBITRARY_SIZE = /^text-\[(length:|\d|\.\d|calc|clamp|min\(|max\()/

/** The utility without variants (`md:hover:`), important marker (`!`) and negative sign. */
function baseUtility(token) {
  let depth = 0
  let start = 0
  for (let i = 0; i < token.length; i++) {
    const c = token[i]
    if (c === '[' || c === '(') depth++
    else if (c === ']' || c === ')') depth--
    else if (c === ':' && depth === 0) start = i + 1
  }
  return token.slice(start).replace(/^!/, '').replace(/!$/, '').replace(/^-/, '')
}

/** Returns the replacement hint if the class is banned, otherwise null. */
function checkClass(token) {
  const u = baseUtility(token)
  if (!u || ALLOWED.has(u)) return null
  if (u in EXACT) return EXACT[u]
  if (ALIGN_CONTENT.test(u)) return 'the align / justify props'
  if (TEXT_SIZE.test(u) || TEXT_ARBITRARY_SIZE.test(u)) return 'Text variant'
  if (TEXT_ALIGN.test(u)) return 'Text align'
  for (const [prefixes, hint] of PREFIXES) {
    for (const p of prefixes) {
      if (u === p || u.startsWith(`${p}-`)) return hint
    }
  }
  return null
}

const isClassCall = (node) =>
  node.type === 'CallExpression' && node.callee.type === 'Identifier' && CLASS_FUNCTIONS.has(node.callee.name)

/** Collects [node, text] pairs for every string that can end up in a class list. */
function collectStrings(node, out) {
  if (!node) return
  switch (node.type) {
    case 'Literal':
      if (typeof node.value === 'string') out.push([node, node.value])
      break
    case 'TemplateLiteral':
      for (const q of node.quasis) out.push([q, q.value.cooked ?? q.value.raw])
      for (const e of node.expressions) collectStrings(e, out)
      break
    case 'JSXExpressionContainer':
      collectStrings(node.expression, out)
      break
    case 'ConditionalExpression':
      collectStrings(node.consequent, out)
      collectStrings(node.alternate, out)
      break
    case 'LogicalExpression':
      collectStrings(node.left, out)
      collectStrings(node.right, out)
      break
    case 'ArrayExpression':
      for (const el of node.elements) collectStrings(el, out)
      break
    case 'ObjectExpression':
      // clsx({ 'flex gap-2': on }) uses keys; cva(…, { variants: { size: { sm: 'p-2' } } }) uses values.
      for (const prop of node.properties) {
        if (prop.type !== 'Property') continue
        if (prop.key.type === 'Literal') collectStrings(prop.key, out)
        collectStrings(prop.value, out)
      }
      break
    case 'CallExpression':
      if (isClassCall(node)) for (const arg of node.arguments) collectStrings(arg, out)
      break
    default:
      break
  }
}

function insideClassAttribute(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === 'JSXAttribute' && CLASS_ATTRIBUTES.has(jsxName(p.name))) return true
    if (isClassCall(p) && p !== node) return true
  }
  return false
}

const noLayoutClasses = {
  meta: {
    type: 'problem',
    docs: { description: 'Layout and typography come from layout-kit props, not from Tailwind classes.' },
  },
  create(context) {
    function check(root) {
      const strings = []
      collectStrings(root, strings)
      for (const [node, text] of strings) {
        for (const token of text.split(/\s+/)) {
          if (!token) continue
          const hint = checkClass(token)
          if (hint) {
            context.report({
              node,
              message: `"${token}" is a layout or typography class. Use ${hint} instead. (layout-kit)`,
            })
          }
        }
      }
    }
    return {
      JSXAttribute(node) {
        if (CLASS_ATTRIBUTES.has(jsxName(node.name))) check(node.value)
      },
      CallExpression(node) {
        // Calls inside className={…} or inside another class call are checked from there.
        if (isClassCall(node) && !insideClassAttribute(node)) check(node)
      },
    }
  },
}

// ---------------------------------------------------------------------------
// require-disable-reason

const DIRECTIVE = /^\s*(?:oxlint|eslint)-disable(?:-next-line|-line)?(?:\s|$)/

const requireDisableReason = {
  meta: {
    type: 'suggestion',
    docs: { description: 'A disable comment must say why, so every exception is visible and reasoned in review.' },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!DIRECTIVE.test(comment.value)) continue
          const reason = comment.value.split(/\s--\s/)[1]
          if (!reason || !reason.trim()) {
            context.report({
              loc: comment.loc,
              message: 'Disable comments need a reason: `// oxlint-disable-next-line rule -- why`. (layout-kit)',
            })
          }
        }
      },
    }
  },
}

export default {
  meta: { name: 'layout-kit' },
  rules: {
    'no-raw-elements': noRawElements,
    'no-layout-classes': noLayoutClasses,
    'require-disable-reason': requireDisableReason,
  },
}
