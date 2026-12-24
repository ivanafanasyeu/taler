// Stops every way of putting raw HTML into the page. See SECURITY.md.
const names = new Set(['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'dangerouslySetInnerHTML'])

const check = (context, node, key) => {
  if (names.has(key.name) || names.has(key.value)) {
    context.report({ node, message: 'Never insert raw HTML. See SECURITY.md.' })
  }
}

export default {
  meta: { name: 'taler' },
  rules: {
    'no-raw-html': {
      create: (context) => ({
        MemberExpression: (node) => check(context, node, node.property),
        Property: (node) => check(context, node, node.key),
        JSXAttribute: (node) => check(context, node, node.name),
      }),
    },
  },
}
