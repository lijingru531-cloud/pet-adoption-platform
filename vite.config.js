import { defineConfig, loadEnv } from 'vite';
import uniModule from '@dcloudio/vite-plugin-uni';
import path from 'node:path';

// 兼容 CJS/ESM interop：不同环境下默认导出可能嵌套一层，统一提取为可调用函数
const uni = uniModule.default || uniModule;

// uniapp (Vue3) 工程配置：Vite 构建，条件编译支持 微信小程序 / H5 / App 三端。
// 通过 alias '@' 指向 src，保证跨端相对引用一致。
export default defineConfig(({ mode }) => {
  // 读取 .env / .env.local 中 VITE_ 前缀变量
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [uni()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    css: {
      preprocessorOptions: {
        scss: {
          // uview-plus 与 uni.scss 注入仍使用 @import（Sass 已弃用但暂不能改第三方源码），
          // 关闭对应弃用告警，避免开发态日志被重复刷屏。
          silenceDeprecations: ['import', 'legacy-js-api'],
          additionalData: `@import "${path.resolve(__dirname, 'src/uni.scss').replace(/\\/g, '/')}";`,
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
    },
    build: {
      // 提升 chunk 体积上限，避免 warns
      chunkSizeWarningLimit: 2000,
    },
    define: {
      // 注入给 src/env/config.js 的运行时配置
      __APP_ENV__: JSON.stringify({
        VITE_USE_MOCK: env.VITE_USE_MOCK !== 'false', // 默认 true
        VITE_CLOUD_BASE_URL: env.VITE_CLOUD_BASE_URL || '',
        VITE_DEEPSEEK_API_KEY: env.VITE_DEEPSEEK_API_KEY || '',
        VITE_DEEPSEEK_BASE_URL: env.VITE_DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1',
        VITE_DEEPSEEK_MODEL: env.VITE_DEEPSEEK_MODEL || 'deepseek-chat',
      }),
    },
  };
});
