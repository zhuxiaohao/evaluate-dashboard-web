import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib'
import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'

const root = fileURLToPath(new URL('.', import.meta.url))

/** 构建期同时产出 .gz 与 .br 静态预压缩文件，配合 Nginx gzip_static / brotli_static */
function precompressAssets(): Plugin {
  return {
    name: 'precompress-assets',
    apply: 'build',
    closeBundle() {
      const assetsDir = join(root, 'dist/assets')
      if (!existsSync(assetsDir)) return
      for (const name of readdirSync(assetsDir)) {
        if (!/\.(js|css|svg)$/.test(name) || name.endsWith('.gz') || name.endsWith('.br')) continue
        const file = join(assetsDir, name)
        const content = readFileSync(file)
        if (content.length < 1024) continue
        writeFileSync(`${file}.gz`, gzipSync(content, { level: 9 }))
        writeFileSync(
          `${file}.br`,
          brotliCompressSync(content, {
            params: {
              [zlibConstants.BROTLI_PARAM_QUALITY]: 11,
              [zlibConstants.BROTLI_PARAM_MODE]: zlibConstants.BROTLI_MODE_TEXT,
            },
          }),
        )
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, 'VITE_')
  // dev 与 preview 共用同一套接口代理，保证本地预览生产产物时也能拿到真实数据
  const proxy: Record<string, ProxyOptions> = {
    '/api': {
      target: env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8080',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api/, ''),
      timeout: 30000,
      proxyTimeout: 30000,
    },
  }
  return {
    base: './',
    plugins: [react(), precompressAssets()],
    build: {
      // 生产生成 hidden sourcemap：不注入 JS 引用，仅存档在打包机供排障还原（issues/125 O-01）
      sourcemap: mode === 'production' ? 'hidden' : false,
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            const normalized = id.replace(/\\/g, '/')
            // ECharts 与 zrender 保持在同一 chunk，避免跨 chunk 异步注册顺序异常
            if (normalized.includes('/echarts/') || normalized.includes('/zrender/')) {
              return 'echarts-lib'
            }
            if (
              normalized.includes('/react/') ||
              normalized.includes('/react-dom/') ||
              normalized.includes('/scheduler/')
            ) {
              return 'react-core'
            }
            if (normalized.includes('/@ant-design/icons')) {
              return 'antd-icons'
            }
            if (
              normalized.includes('/rc-') ||
              normalized.includes('/@rc-component/') ||
              normalized.includes('/@ant-design/cssinjs') ||
              normalized.includes('/@ant-design/colors') ||
              normalized.includes('/@ant-design/fast-color')
            ) {
              return 'rc-components'
            }
            if (normalized.includes('/antd/') || normalized.includes('/@ant-design/')) {
              return 'antd-core'
            }
            if (normalized.includes('/axios/') || normalized.includes('/dayjs/')) {
              return 'utils-vendor'
            }
            if (normalized.includes('/html-to-image/')) {
              return 'html-to-image'
            }
            return 'vendor-misc'
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
      proxy,
    },
    preview: {
      host: '0.0.0.0',
      port: 4173,
      proxy,
    },
  }
})
