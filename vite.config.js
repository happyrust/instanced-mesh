import { resolve } from 'path';
import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import { externalizeDeps } from 'vite-plugin-externalize-deps';
import glsl from 'vite-plugin-glsl';

export default defineConfig(({ command }) => ({
  publicDir: command === 'build' ? false : 'public',
  // 配置静态资源服务器，允许访问 models 目录
  server: {
    fs: {
      allow: ['..']
    }
  },
  resolve: {
    alias: {
      '@three.ez/instanced-mesh': resolve(__dirname, 'src/index.ts')
    }
  },
  build: {
    sourcemap: true,
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      fileName: 'build/index',
      formats: ['es', 'cjs']
    }
  },
  plugins: [
    glsl(),
    externalizeDeps(),
    viteStaticCopy({
      targets: [{
        src: ['LICENSE', 'package.json', 'README.md'],
        dest: './'
      }]
    })
  ]
}));
