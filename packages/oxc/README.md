# @gedatou/cadenza-oxc

cadenza 和它的使用方共用的前端规则：Oxlint、Oxfmt 的配置和 TypeScript 的严格选项。规则改一处，各项目升级版本就跟上。

## 安装

```bash
pnpm add -D @gedatou/cadenza-oxc oxlint oxlint-tsgolint oxfmt
```

`oxlint`、`oxlint-tsgolint`、`oxfmt` 的版本是锁死的 peer：Oxlint 的 JS 插件接口还是 alpha，Oxfmt 还没到 1.0，换版本可能多报问题或改变排版。
ESLint 插件由这个包自带，项目里不用再装。

## 入口

| 入口 | 内容 |
| --- | --- |
| `/oxlint` | 所有前端共用的规则 |
| `/oxlint-app` | 上面这些，加上应用才有的：TanStack Query / Router、`@/` 导入、颜色只用主题变量 |
| `/oxfmt` | 共用的排版选项 |
| `/tsconfig` | 共用的 TypeScript 严格选项 |

## 用法

```ts
// oxlint.config.ts
import app from '@gedatou/cadenza-oxc/oxlint-app'
import { defineConfig } from 'oxlint'

export default defineConfig({
  extends: [app],
  settings: { 'better-tailwindcss': { entryPoint: 'src/styles.css', rootFontSize: 16 } },
  ignorePatterns: ['src/generated/**'],
  rules: {
    // 只写和共用规则不一样的，并写明原因。
  },
})
```

```ts
// oxfmt.config.ts
import shared from '@gedatou/cadenza-oxc/oxfmt'
import { defineConfig } from 'oxfmt'

export default defineConfig({
  ...shared,
  sortTailwindcss: { stylesheet: './src/styles.css', functions: ['cn', 'cva'] },
  ignorePatterns: ['src/generated/**'],
})
```

```json
{ "extends": "@gedatou/cadenza-oxc/tsconfig" }
```

`ignorePatterns` 必须写在项目自己的配置里：Oxlint 不从 `extends` 继承它。
