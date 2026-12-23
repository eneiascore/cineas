import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECTS_DIR = path.resolve(__dirname, 'projects');
const GLOBAL_SFX_DIR = path.resolve(__dirname, 'assets', 'sfx');

function listProjects() {
  if (!fs.existsSync(PROJECTS_DIR)) return [];
  return fs
    .readdirSync(PROJECTS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(PROJECTS_DIR, name, 'roteiro.json')))
    .sort();
}

/**
 * Plugin Vite para arquitetura de projetos isolados (`projects/`):
 * - Expõe `/__cineas__/projects` com a lista ao vivo de projetos disponíveis.
 * - Garante 404 real para assets ausentes dentro de `/projects/` (evitando SPA fallback HTML
 *   que quebraria imports dinâmicos e fallbacks inteligentes de `.js`/`.glb`/`.png`).
 * - Copia `projects/` para `dist/projects/` no build de produção.
 */
function cineasProjectsPlugin() {
  return {
    name: 'cineas-projects-plugin',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqUrl = (req.url || '').split('?')[0];

        if (reqUrl === '/models' || reqUrl === '/models/') {
          req.url = '/models.html';
          next();
          return;
        }

        if (reqUrl === '/__cineas__/projects') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ projects: listProjects() }));
          return;
        }

        if (reqUrl.startsWith('/assets/sfx/')) {
          const decoded = decodeURIComponent(reqUrl.slice('/assets/sfx/'.length));
          const resolved = path.resolve(GLOBAL_SFX_DIR, decoded);
          const insideSfx =
            resolved === GLOBAL_SFX_DIR || resolved.startsWith(GLOBAL_SFX_DIR + path.sep);

          if (!insideSfx || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end('Global SFX asset not found');
            return;
          }

          res.statusCode = 200;
          res.setHeader('Content-Type', resolved.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav');
          fs.createReadStream(resolved).pipe(res);
          return;
        }

        if (reqUrl.startsWith('/projects/')) {
          const decoded = decodeURIComponent(reqUrl.slice('/projects/'.length));
          const resolved = path.resolve(PROJECTS_DIR, decoded);
          const insideProjects =
            resolved === PROJECTS_DIR || resolved.startsWith(PROJECTS_DIR + path.sep);

          if (!insideProjects || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end('Project asset not found');
            return;
          }
        }

        next();
      });
    },
    closeBundle() {
      const distProjects = path.resolve(__dirname, 'dist', 'projects');
      if (fs.existsSync(PROJECTS_DIR)) {
        fs.cpSync(PROJECTS_DIR, distProjects, { recursive: true });
      }
      const distGlobalSfx = path.resolve(__dirname, 'dist', 'assets', 'sfx');
      if (fs.existsSync(GLOBAL_SFX_DIR)) {
        fs.cpSync(GLOBAL_SFX_DIR, distGlobalSfx, { recursive: true });
      }
      const distMetaDir = path.resolve(__dirname, 'dist', '__cineas__');
      fs.mkdirSync(distMetaDir, { recursive: true });
      fs.writeFileSync(
        path.join(distMetaDir, 'projects'),
        JSON.stringify({ projects: listProjects() }),
        'utf-8'
      );
    }
  };
}

export default defineConfig({
  plugins: [cineasProjectsPlugin()],
  server: {
    host: true,
    port: 5173,
    fs: {
      allow: [__dirname, PROJECTS_DIR]
    }
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        models: path.resolve(__dirname, 'models.html')
      }
    }
  }
});
