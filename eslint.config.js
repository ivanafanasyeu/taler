import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

const rawHtml = 'Never insert raw HTML. See SECURITY.md.'
const rawHtmlNames = '/^(innerHTML|outerHTML|insertAdjacentHTML|dangerouslySetInnerHTML)$/'

export default defineConfig(
  globalIgnores(['dist', 'coverage', '.vercel', '.claude']),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
  },
  {
    files: ['src/web/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    rules: {
      'no-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-syntax': [
        'error',
        { selector: `MemberExpression[property.name=${rawHtmlNames}]`, message: rawHtml },
        { selector: `MemberExpression[property.value=${rawHtmlNames}]`, message: rawHtml },
        { selector: `Property[key.name=${rawHtmlNames}]`, message: rawHtml },
        { selector: `Property[key.value=${rawHtmlNames}]`, message: rawHtml },
        { selector: `JSXAttribute[name.name=${rawHtmlNames}]`, message: rawHtml },
      ],
    },
  },
)
