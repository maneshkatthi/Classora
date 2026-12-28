import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'classora-offline-shell',
    apply: 'build',
    enforce: 'post',
    generateBundle(_,bundle) {
      const hash=createHash('sha256')
      const assets=['/index.html','/tab_logo.png','/logo_nav.png']
      for(const chunk of Object.values(bundle)){
        if(chunk.fileName.endsWith('.map')) continue
        hash.update(chunk.type==='chunk'?chunk.code:chunk.source)
        assets.push('/'+chunk.fileName)
      }
      for(const folder of ['standard_fonts','wasm']){
        const dir=path.resolve(__dirname,'node_modules/pdfjs-dist',folder)
        for(const name of readdirSync(dir)){
          const fileName='pdf-assets/'+folder+'/'+name
          const source=readFileSync(path.join(dir,name))
          hash.update(source)
          this.emitFile({type:'asset',fileName,source})
          assets.push('/'+fileName)
        }
      }
      const worker=readFileSync(path.resolve(__dirname,'offline-worker.js'),'utf8')
      const cache='classora-shell-'+hash.update(worker).digest('hex').slice(0,16)
      this.emitFile({type:'asset',fileName:'sw.js',source:
        'const CACHE='+JSON.stringify(cache)+', ASSETS='+JSON.stringify([...new Set(assets)])+';\n'+worker})
    }
  }],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
