import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const port = loadEnv(mode, '../../', 'PORT').PORT ?? '3000';
  const target = 'http://127.0.0.1:' + port;
  return {
    plugins: [react(), tailwind()],
    optimizeDeps: { include: ['@supportflow/contracts'] },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 10,
              },
              { name: 'ui', test: /node_modules[\\/](@ant-design|antd|@rc-component)[\\/]/ },
            ],
          },
        },
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': target,
        '/health': target,
        '/docs': target,
        '/socket.io': { target, ws: true },
      },
    },
  };
});
